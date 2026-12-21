# Ticket #129 — Rééquilibrage gameplay avant VIP : pioche, économie, PV et collections

- Ticket : [#129 — [P1] Rééquilibrage gameplay avant VIP — pioche, économie, HP et collections](https://github.com/ReC82/Dig/issues/129) (GO du propriétaire du 09/12 + complément « coffres » du 09/12 16:53 UTC)
- Session : 09/12/2026 (DIGORCH), branche `docs/129-reequilibrage-gameplay`
- Annexe chiffrée : [`2026-12-09_ticket-129-simulations.md`](2026-12-09_ticket-129-simulations.md) (toutes les tables)
- Classement : **Après lancement** (le MVP fonctionne ; c'est un prérequis du VIP #130, pas du partage public).

## 1. État réel

**Étude livrée (rapport + simulateur), intégrée dans `develop`. Rien n'est modifié dans le jeu.**

Comme demandé (« aucune modification économique majeure en production avant validation des valeurs », « aucune modification production autorisée par ce commentaire »), cette session ne change aucun réglage, catalogue ni code servi aux joueurs. Le seul code ajouté est un outil d'étude, plus des options facultatives dans deux simulateurs existants. Aucun déploiement n'est nécessaire.

`Changelog-joueur: aucun (étude et outil de simulation, rien de visible en jeu)`.

## 2. Résumé pour décider (2 minutes)

1. **Le vrai problème n'est pas la pioche : c'est que les pièces perdent toute valeur en 1 à 3 jours.**
   - Donnée réelle S50 (saison ouverte le lundi 07/12) : au bout de ≤ 2,7 jours, le meilleur compte est à 299 m, avec **Pioche 15, Sac 12 et Chance 12 tous au maximum** et ≈ 2 M de pièces sans usage.
   - Simulation : le joueur **casual (3 × 10 min/j) a tout au maximum après 1,3 h de jeu** (jour 2–3). Il termine la saison avec ≈ 11 M de pièces inutilisées ; le régulier avec ≈ 12,7 M ; l'assidu avec ≈ 68 M.
   - Conséquence directe : un coffre en bois à 300–600 pièces (tables fixes) ne vaut rien face à 1 M de fortune. Le « 155 pièces » observé correspond probablement à une vieille caisse (80–400) ; le coffre en bois donne 300–600, toujours fixe.
2. **Ne pas réduire la réserve de la pioche** (hypothèses 500/750/1 000). Elle punit les joueurs occasionnels (−20 à −47 % de blocs au clic) et ne freine ni l'assidu ni le bot (0 à +4 %), car ils rachètent des charges en pièces. **Garder 5 000 / 10 s.**
3. **Le levier anti-abus est la recharge en pièces** : au-delà de ≈ 200–300 m, une charge achetée rapporte autant ou plus qu'elle ne coûte. Les pièces deviennent donc des blocs au clic, donc du classement. Le bot simulé dépense ≈ 248 M de pièces en recharges par saison. **À plafonner avant toute hausse des revenus en pièces** (proposé : 1 réserve complète par jour).
4. **Coûts : multiplier par 5 seulement les niveaux hauts** (Pioche 10→11 et plus ; Sac et Chance 8→9 et plus).
   - Le début de saison reste fluide : l'occasionnel perd −2,8 %.
   - Le maximum est repoussé : 5 % des casual et 10 % des réguliers l'atteignent (100 % aujourd'hui). Les pièces restantes en fin de saison passent de ≈ 11 M à ≈ 1,2 M.
   - Coût total pour tout acheter : 3,1 M → 14,4 M.
5. **Coffres de la mine indexés sur la progression de la saison**, en « équivalents blocs » :
   - montant = vieille caisse 3–6 blocs, bois 5–10, fer 10–20 × valeur moyenne d'un bloc au palier de 25 m de la profondeur **maximale de la saison** × Sac une seule fois ;
   - plancher = montant actuel, plafond 250 000 ;
   - jamais calculé sur le solde, le bloc courant, un boost ou le bonus du jour.
   - Exemple : coffre en bois à 300 m avec Sac 12 = **25 000–51 000** au lieu de 300–600.
   - Les coffres pèsent alors ≈ 10–14 % des pièces, pour +14 à +22 % de pièces. Combiné aux coûts ×5 des niveaux hauts, l'inflation est absorbée.
6. **« 10 000 PV pour 640 pièces » est une variance voulue (#32), pas une dérive de la courbe.**
   - En moyenne, 100 PV rapportent **2 à 3 fois plus** à 300–500 m qu'à 25 m.
   - Le cas observé : une pierre (5 pièces de base) tirée avec les PV d'un diamant. Cela concerne 3 à 5 % des blocs au-delà de 50 m.
   - Une « prime de résistance » (α = 0,5) coûterait +14 à +25 % d'inflation et **+18,6 % de blocs au bot** via les recharges. **Non recommandée** : il vaut mieux l'afficher clairement (#133).
7. **Collections hebdomadaires : un quota, pas des chances plus basses.**
   - Aujourd'hui, 77 % des réguliers ont 7/7 le mardi (réel : trophée S50 gagné le mardi 08/12 au matin).
   - Baisser les chances rend la série inaccessible aux occasionnels (43 % → 2–11 %).
   - Proposé : **mêmes chances + quota cumulatif de 2 objets par jour écoulé** (2 le lundi, 4 le mardi, 6 le mercredi…, rattrapage possible).
   - Résultat : 7/7 au plus tôt jeudi (réguliers : 0 % le mardi, 79 % le vendredi, 96 % en fin de semaine) ; nouvel entrant du vendredi : 94 % (inchangé) ; occasionnel : 33 % (contre 43 %).
8. **Conversion pièces → fragments** : seulement si tu rouvres #49. Elle serait très chère et plafonnée : 1 par semaine, au prix de 200 blocs de référence (≈ 190 000 pièces à 100 m, ≈ 1 M à 300 m). Elle n'est **pas** réactivée (`fragment_shop` reste suspendue).
9. **VIP (#130)** : à n'étudier qu'après validation de ces valeurs. Une réserve ×2 sans changer la recharge donne ≈ +4 à +5 % de classement (#123) ; une recharge plus rapide reste à proscrire.

## 3. Données réelles (copie en lecture seule de la production du 09/12 ≈ 18:30 UTC, agrégats anonymes)

| Mesure | Valeur |
|---|---|
| Comptes | 8 (5 actifs en S50 ; 2 inactifs depuis le 10/11 ; 1 vide) |
| S50 (ouverte le 07/12 00:00) — profondeurs | 299 · 267 · 199 · 194 · 91 m |
| Améliorations du 1er compte | Pioche 15, Sac 12, Chance 12, Auto-Dig 4 : **tout au maximum** ; ≈ 2,0 M de pièces non dépensées |
| 2e et 3e comptes | Pioche 13 / 11 ; Sac 8 / 8 ; Chance 11 / 8 ; 0,08–0,11 M de pièces |
| Pièces gagnées (cumul, tous comptes) | ≈ 19,3 M · 2,9 M · 3,0 M · 0,7 M · 0,07 M |
| Recharges de pioche (cumul) | 2 comptes : 9 821 + 4 750 charges pour ≈ 632 000 + 168 000 pièces |
| Réserve de pioche | 5 000 / 10 s pour tous (`pickaxe_charge_settings` : 1 seul compte au niveau 1 de capacité et de vitesse) |
| Tables de coffres publiées | v2 du 10/11 (« équilibrage frag ») : mine commun 80–180 / 200–400, rare 300–600, épique 600–1 200 ; boutique 800 / 15 000 / 80 000 |
| Améliorations publiées | catalogue v1 (identique au code), `upgrade_cost_multiplier` = 1 ; boutique de fragments et reroll **suspendus** par le propriétaire (05/11) |
| Collections hebdo | Trophée S49 gagné le samedi 06/12 (série publiée le 05/12), **trophée S50 gagné le mardi 08/12 à 09:51 UTC** |
| Coffres trouvés (cumul) | 154 · 49 · 46 · 17 · 3 |

Limite : 5 joueurs actifs, tous collègues. Ces chiffres valident l'ordre de grandeur des simulations (maximum atteint en 2–3 jours), pas une distribution.

## 4. Mécaniques réelles vérifiées dans le code

| Point | Réalité (fichier) |
|---|---|
| PV d'un bloc | `hpBase(type tiré SANS Chance) × (1 + 0,12 × (prof − 1))` (`public/js/blocks.js` spawn, #32) |
| Récompense d'un bloc | `reward(nature tirée AVEC Chance) × (1 + 0,05 × (prof − 1))` × Sac (1 + 0,3/niv.) × Cœur doré × boost × bonus du jour (`main.js` handleBlockDestroyed) |
| Coffre de la mine | `Chests.open` : table fixe par rareté, **aucun** effet de la profondeur, du Sac ou du boost ; tirage reproductible (#35) côté navigateur |
| Coffres de la boutique | prix fixes (admin) ; tirage serveur (`chestShop.js`) ; une table qui rend ≥ 100 % de son prix est refusée (`rewardTables.js`) |
| Recharge de pioche | `3 × (1 + 5 %/m)` par charge (`pickaxeCharges.refillCost`), sans limite quotidienne |
| Améliorations | Pioche 15 niv. (1,95 M), Chance 12 (0,52 M), Sac 12 (0,62 M) ; remises à zéro à chaque saison avec les pièces (`_applySeasonReset`) |
| Collections hebdo | communs 4 %, peu communs 2 % (jeu, `Collection.tryDrop`, à chaque bloc, Auto-Dig compris) ; rare et légendaire à chance croissante côté serveur (`collectionPity.js`) |

## 5. Résultats des simulations (détail dans l'annexe)

### 5.1 Situation actuelle (pioche 5 000 / 10 s)

| Profil | Heures jouées / semaine | Profondeur | Tout au max après | Pièces restantes en fin de saison |
|---|---|---|---|---|
| Occasionnel 2 × 6 min/j, 5 j/7 | 1 h | 286 m | jamais (Pioche 12) | 0,14 M |
| Casual 3 × 10 min/j | 3,5 h | 624 m | **1,3 h** | 11,2 M |
| Régulier 1 h/j + 1 h onglet | 14 h | 682 m | 4,4 h | 12,7 M |
| Assidu 3 h/j + 4 h onglet, recharges | 49 h | 1 727 m | 7,1 h | 68,5 M (et 62,8 M dépensés en recharges) |
| Bot nocturne 8 h, recharges | 56 h | 2 668 m | 6,9 h | 0,6 M (248 M en recharges) |

### 5.2 Réserve de la pioche (blocs au clic, écart avec 5 000 / 10 s)

| Réserve | Occasionnel | Casual | Régulier | Assidu | Bot |
|---|---|---|---|---|---|
| 2 500 / 10 s | 0 % | −7 % | −20 % | +1 % | −1 % |
| **1 000 / 10 s** | **−20 %** | **−35 %** | **−37 %** | +1 % | −2 % |
| **750 / 10 s** | **−31 %** | **−42 %** | **−40 %** | +1 % | −3 % |
| **500 / 10 s** | **−39 %** | **−47 %** | **−44 %** | +1 % | −3 % |
| 1 000 / 3 s | −19 % | −32 % | −33 % | +3 % | +2 % |

Une séance de 10 min à 5–8 clics/s consomme 3 000 à 4 800 coups : une réserve de 1 000 se vide en 2 à 3 minutes. Réduire la réserve frappe exactement le public prioritaire.

### 5.3 Combinaison recommandée (pioche inchangée)

| Profil | Réglage | Blocs au clic | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|
| Occasionnel | actuel → **niveaux hauts ×5 + coffres indexés** | 285 → 276 (−3,2 %) | jamais → jamais | 0,14 M → 0,30 M |
| Casual | idem | 623 → 572 (−8,1 %) | 1,3 h ; 100 % → 3,2 h ; 16 % | 11,2 M → 1,4 M |
| Régulier | idem | 629 → 588 (−6,4 %) | 4,4 h ; 100 % → 12,2 h ; 45 % | 12,7 M → 2,0 M |
| Assidu | idem | 1 603 → 1 585 (−1,1 %) | 7,1 h → 14,5 h | 68,5 M → 65,5 M |
| Bot | idem | 2 667 → 2 725 (+2,2 %) | 6,9 h → 10,1 h | — |

**Point d'attention** : sans plafond de recharge, l'assidu et le bot transforment les pièces des coffres en coups supplémentaires (bot +2,2 %). Le plafond de recharge (§ 6.1) doit donc passer **avant** les coffres indexés.

## 6. Proposition chiffrée (rien n'est appliqué)

### 6.1 Pioche
- **Base inchangée** : 5 000 coups, +1 toutes les 10 s, seuil de reprise 10 %.
- **Recharges en pièces** :
  - au plus **1 réserve complète achetée par jour et par compte** (5 000 charges, quelle que soit la formule) ;
  - prix inchangé ;
  - compteur serveur journalier (heure de Bruxelles), même registre que l'audit de la pioche.
- **Interface compacte** (après validation) : une puce « ⛏ 82 % » à côté des PV au lieu de la barre et du bouton sous le bloc. Un clic ouvre une fiche avec la réserve exacte, le temps avant le plein, la recharge restante du jour, les recharges et l'explication du coup émoussé. Fiche commune mobile/PC, même modèle que les fiches du HUD (#108).

### 6.2 Améliorations de saison (catalogue admin #69, nouvelle version)
| Niveau | Pioche | Sac | Chance |
|---|---|---|---|
| Niveaux bas | inchangés (1→10 : 247 k au total) | inchangés (0→8 : 69 k) | inchangés (0→8 : 55 k) |
| Niveaux hauts (×5) | 10→11 : 600 k · 1 M · 1,6 M · 2,4 M · 14→15 : 3,5 M | 8→9 : 315 k · 525 k · 800 k · 11→12 : 1,125 M | 8→9 : 260 k · 440 k · 675 k · 11→12 : 950 k |
| Total | 1,95 M → 9,2 M | 0,62 M → 2,8 M | 0,52 M → 2,4 M |

Aucun nouveau niveau, aucun effet changé : seul le prix des niveaux hauts change. Variante plus douce, si tu préfères : ×3 partout (casual −10 %, occasionnel −12 %, donc plus dur pour l'occasionnel).

### 6.3 Coffres de la mine (nouveau type de ligne « pièces indexées »)
- **Formule** : `pièces = arrondi(U(a, b) × Réf(palier) × M)`, bornée par [minimum actuel de la ligne, 250 000].
  - `palier` = profondeur maximale de la saison arrondie aux 25 m inférieurs.
  - `Réf` = valeur moyenne d'un bloc ordinaire à cette profondeur (catalogue publié, Chance 0, hors coffres).
  - `M` = Sac × Cœur doré, appliqué une seule fois. Pas de boost, de bonus du jour, de souvenirs ni de solde.
- **Équivalents blocs (a–b)** :
  - vieille caisse **3–6**, coffre en bois **5–10**, coffre en fer **10–20** ;
  - barème « généreux » simulé : 5–10 / 10–20 / 25–50, soit +20 à +51 % de pièces, non recommandé ;
  - les paliers 25–50 / 50–100 / 100–200 évoqués conviennent aux coffres de la **boutique** (§ 6.4), pas à la mine (trop fréquents : ≈ 6 % des blocs).
- **Exemples** :
  - bois : 300–572 à 25 m (Sac 3) · 4 800–9 500 à 100 m (Sac 8) · 25 000–51 000 à 300 m (Sac 12) ;
  - fer : 51 000–101 000 à 300 m.
- **Équivalent temps** : un coffre en bois ≈ 5–10 blocs, soit 10 à 40 s de minage à la même profondeur.
- **Protections** :
  - le palier est fondé sur le maximum de la saison, donc remonter ou rester sur un bloc ne change rien ;
  - l'ouverture est immédiate et reproductible (#35), donc on ne peut pas la différer ;
  - le plancher fait que personne ne gagne moins qu'aujourd'hui, et le plafond limite les montants ;
  - boosts et fragments gardent leurs poids ;
  - pour le VIP : aucun multiplicateur propre au VIP sur ces montants.

### 6.4 Coffres de la boutique (phase 2, à décider)
Prix fixes de 800 / 15 000 / 80 000 : avec 11 M en fin de saison, le coffre simple devient gratuit. Proposition à simuler en phase 2 : indexer **prix et lignes « pièces » avec le même facteur** `Réf(palier) × M / Réf(25 m)`, pour garder le ratio de retour de chaque table (< 80 %, garde-fou existant), en restant dans les équivalents 25–50 / 50–100 / 100–200 blocs. Les limites par saison ne changent pas.

### 6.5 Collections hebdomadaires
**Chances inchangées + quota cumulatif** : au plus 2 × (jours écoulés depuis lundi) objets de la série de la semaine, avec rattrapage.
- Côté jeu : `Collection.tryDrop`.
- Côté serveur : `collectionPity`, compté sur `collection_pity` + collection.
- Objets « origines » et souvenirs mensuels non concernés.

| Profil | 7/7 le mardi soir (actuel → proposé) | fin de semaine |
|---|---|---|
| Régulier S1 | 77 % → 0 % | 100 % → 96 % |
| Régulier installé | 99 % → 0 % | 100 % → 100 % |
| Nouvel entrant (vendredi) | 0 % → 0 % | 92 % → 94 % |
| Occasionnel 20 min, 4 j/7 | 0 % → 0 % | 43 % → 33 % |

### 6.6 Prime de résistance, gemmes, fragments
- **Prime de résistance** : non (inflation, et avantage au bot via les recharges). Afficher plutôt les PV et les pièces prévues dans le détail du bloc (#133).
- **Gemmes** : aucune modification automatique.
  - Elles achètent l'Auto-Dig 3–6 (65 💎) et les arbres de pioche (605 💎 par arbre).
  - La règle de #123 tient : ne pas vendre de gemmes contre des euros tant qu'elles achètent la vitesse de la pioche.
- **Fragments** : rien n'est réactivé. Si #49 est rouvert, la conversion serait limitée à 1 par semaine au prix de 200 × `Réf(palier) × M`.

## 7. Plan de migration (sans pénalité rétroactive)

1. **Phase 0, sans effet en jeu** (ticket technique) :
   - outil admin « Aperçu » : valeur de référence, coffres et coûts par profil et par profondeur, calculés par le même module que le jeu ;
   - télémétrie agrégée : recharges par jour, heure du maximum, jour du 7/7.
2. **Phase 1, au début d'une saison (lundi 00:00)** :
   - plafond de recharge journalier ;
   - catalogue d'améliorations v2 (niveaux hauts ×5), publié dans l'admin #69 avec une date d'effet au changement de saison ;
   - quota des collections pour les séries suivantes.
   - Comme les pièces et les améliorations sont remises à zéro à chaque saison, **personne ne perd rien** : ni gemmes, ni fragments, ni reliques, ni arbres de pioche, ni collections, ni classements passés.
   - Entrée de changelog joueur (`feature`, `major`).
3. **Phase 2, une saison plus tard** :
   - coffres de la mine indexés : nouveau type de ligne dans `reward_tables` v3, `Chests.open` côté jeu, validation à la sauvegarde avec un plafond par coffre ;
   - aperçu dans l'admin, puis coffres de la boutique si validés ;
   - changelog joueur.
4. **Retour arrière** : republier les versions précédentes (catalogues versionnés #37/#69) et désactiver le plafond de recharge dans l'admin. Aucune donnée réécrite.

**Tests à prévoir** :
- identité jeu/serveur de `Réf(palier)` ;
- palier fondé sur le maximum de la saison (bloc courant sans effet) ;
- plancher et plafond ;
- pas de double multiplicateur (boost ou bonus du jour) ;
- plafond de recharge au changement de jour, y compris en multi-onglet ;
- quota de collection côté jeu ET côté serveur, avec rattrapage ;
- simulation de non-régression.

**Recette propriétaire** : en saison, vérifier avec le compte lody qu'un coffre en bois à ≥ 200 m affiche 5–10 blocs de valeur, que la 2e recharge complète du jour est refusée avec un message clair, que Pioche 11 coûte 600 000, et qu'au plus 4 objets de la semaine sont trouvables le mardi.

## 8. Décisions demandées au propriétaire

1. **Réserve de la pioche** : garder 5 000 / 10 s (recommandé) ou tester 2 500 ? **Recommandation : garder 5 000**. 500, 750 et 1 000 sont à exclure (−20 à −47 % pour les occasionnels).
2. **Plafond des recharges en pièces** : 1 réserve complète par jour (recommandé), 3 recharges par jour (#71), ou rien ?
3. **Coûts des améliorations** : (a) niveaux hauts ×5 (recommandé), (b) ×3 partout, (c) autre facteur ?
4. **Coffres de la mine indexés** : équivalents 3–6 / 5–10 / 10–20 (recommandé), barème « généreux » 5–10 / 10–20 / 25–50, ou autre ? Plafond de 250 000 et palier de 25 m : OK ?
5. **Collections** : quota cumulatif 2 par jour avec chances inchangées (recommandé), ou chances plus basses (barème « modéré » : régulier 46 % le mardi, occasionnel 11 % en 7 jours) ?
6. **Ordre** : phase 1 (recharges, coûts, quota) au début de la saison du 21/12 (ou du 28/12 pour ne pas toucher Noël), puis phase 2 (coffres) une saison plus tard ? **Recommandation : oui, et phase 0 tout de suite.**
7. **Conversion pièces → fragments** : rester fermée (recommandé), ou rouvrir #49 avec 1 par semaine à 200 blocs de référence ?

## 9. Fichiers, SHA, procédure de test

- `tools/balance/rebalance-129-sim.js` (nouveau) : sections 1 à 8 de l'annexe.
- `tools/balance/economy-sim.js` : options facultatives `rules.costMult` (par arbre ou niveaux hauts), `rules.mineChestCoins`, `rules.blockReward` et `rules.hpScale`, plus les métriques `pickMaxAt`, `bagMaxAt` et `luckMaxAt`. Sans ces options, les résultats sont identiques (test).
- `tools/balance/collection-drop-sim.js` : option facultative `maxPerDay`, un quota cumulatif par barème. Sans cette option, rien ne change.
- `test/rebalance-129-sim.test.js` (nouveau) : neutralité des options, coûts des niveaux hauts, coffre indexé (palier, plancher, plafond, Sac une seule fois), référence croissante.
- Ce rapport et l'annexe.
- Reproduire : `node tools/balance/rebalance-129-sim.js --runs 100 --only 1,2,4,5,6,8` (≈ 3 min), `--runs 20 --only 3`, `--runs 300 --only 7`. Base temporaire dans `/tmp`, jamais celle de production.

## 10. Vérifications, limites, impact joueurs

- Données réelles lues sur une copie `.backup` de la production, supprimée ensuite. Seuls des agrégats anonymes sont publiés. Rien n'est écrit en production.
- **Limites** :
  - Le simulateur n'inclut ni les souvenirs (#81), ni le bonus du jour (#68), ni les trophées (#100), ni Early Access (#119). Les pièces réelles sont donc **plus élevées** et le maximum est atteint **plus tôt** que simulé.
  - Les profils sont des hypothèses : vitesse de clic constante, pas de pause.
  - Le bot simulé rachète 50 % à chaque panne.
  - La section 3 porte sur 20 joueurs par cas.
- Impact sur les joueurs : aucun, puisque rien n'est appliqué.

## 11. Déploiement

**Non déployé, et inutile** : il n'y a ni code de jeu, ni réglage, ni contenu joueur. La production reste au SHA en service.

**Test fonctionnel à faire par le propriétaire** : aucun en jeu. Il suffit de lire le § 2 et de répondre au § 8.

## 12. Choix techniques faits seul

- J'ai réutilisé les simulateurs de #49, #71, #123 et #39 avec des options rétrocompatibles plutôt que d'écrire un nouveau moteur.
- La référence d'un coffre est la valeur **moyenne** d'un bloc au palier de la profondeur **maximale** de la saison : c'est stable, non manipulable, et cela ne dépend jamais du solde.
- Le quota des collections est **cumulatif** plutôt que journalier : un quota strict de 2 par jour rendait la série impossible pour un nouvel entrant du vendredi (simulé : 0 %).

## 13. Reste à réaliser

Rien dans ce ticket d'étude tant que les décisions du § 8 ne sont pas prises. Ensuite, les phases 0, 1 et 2 (§ 7) feront chacune l'objet d'une livraison, avec des tests et une entrée de changelog joueur pour les phases 1 et 2.

## Intégration (09/12/2026)

- Branche `docs/129-reequilibrage-gameplay` (`070ebd0`). **SHA sur `develop` : `56e3891`** (fusion `--no-ff` sur `f417802`, arbre identique à celui de la branche testée).
- Tests locaux : `npm test` **1456/1456** ; même résultat sans fichier de clé IA (`HOME=$(mktemp -d) npm test`, **1456/1456**). `node scripts/check-player-changelog.js` : 38 entrées valides (aucune ajoutée).
- GitHub Actions : run [48383558391](https://github.com/ReC82/Dig/actions/runs/48383558391) sur `56e3891` → **success**.
- Version servie : `/api/version` = `1.0.0+57e4159`, inchangée. Aucun déploiement nécessaire, car aucun fichier servi aux joueurs n'a changé.

---

## Suite du 19/12/2026 — audit Auto-Dig et gemmes (retour du propriétaire du 19/12)

- Demande : [commentaire du 19/12 13:10 UTC](https://github.com/ReC82/Dig/issues/129#issuecomment-7867606366) et recette du même jour à 13:30 UTC (718 m, 14 M de pièces, 15 💎, 24 fragments, Pioche 15, Chance 12, Sac 12 au max ; Auto-Dig 5→6 coûte 35 💎 pour passer de 7 à 8 dégâts/s).
- Consigne respectée : **aucun changement économique avant GO**. Cette session livre une étude chiffrée, un simulateur et des tests. Aucun réglage, catalogue ni fichier servi aux joueurs n'est modifié.
- Annexe chiffrée : [`2026-12-19_ticket-129-autodig-gemmes-simulations.md`](2026-12-19_ticket-129-autodig-gemmes-simulations.md).
- `Changelog-joueur: aucun (étude, rien de visible en jeu)`. Onglet Bientôt : rien à annoncer, aucun chantier n'est autorisé.

### A. État réel

**Étude intégrée dans `develop`, non déployée (inutile : aucun fichier servi aux joueurs ne change).** Classement : **Après lancement**. C'est un confort de progression, pas un blocage du MVP.

### B. Résumé pour décider

1. **Le constat est confirmé : avec le barème actuel, l'Auto-Dig 6 est hors de portée chaque semaine pour un joueur réel.**
   - L'Auto-Dig se paie 4 + 8 + 18 + 35 = **65 💎**, et il est **remis à 0 chaque lundi**. Pioche, Sac et Chance se paient en pièces ; l'Auto-Dig 3→6 seul exige des gemmes.
   - Après 120 m, un bloc donne une gemme environ **1 fois sur 18** (5,2 à 6,8 % avec Chance 12 ; rubis, émeraude et diamant donnent 1 💎 ; saphir, améthyste et cristal n'en donnent pas).
   - Il faut donc **≈ 1 000 à 1 100 blocs par semaine** pour payer l'Auto-Dig 6 (série quotidienne de 7 💎 comprise). En bêta, les comptes les plus actifs détruisent **250 à 500 blocs par semaine** (S50 : 93 à 439 m ; S51 : le meilleur compte a 507 blocs pour 718 m, bombes comprises).
   - Les bombes (#146) font descendre sans donner de gemme. Les missions graduées (#68) n'ont versé **aucune gemme** en production du 08/12 au 19/12 (table des réclamations). La série quotidienne n'a versé que 0 à 7 💎 par compte, car une série cassée repart au jour 1.
2. **Ce que coûte chaque branche** (annexe § 1) :
   - Pioche 1→15 : 1,95 M 🪙. Chance 0→12 : 0,52 M 🪙. Sac 0→12 : 0,62 M 🪙. Toutes sont remises à 0 chaque saison.
   - Auto-Dig 0→6 : 3 800 🪙 + 65 💎, remis à 0 chaque saison. Le dernier niveau coûte à lui seul 54 % des gemmes, pour +1 dégât/s.
   - Arbres de la pioche (capacité, vitesse) : 605 💎 chacun, **permanents**. Ils sont en concurrence directe avec l'Auto-Dig : ton compte y a mis 30 💎 (niveaux 2 et 2).
   - Boutique en gemmes : fermée. Village : les recettes peuvent contenir des gemmes, mais aucune n'en demande aujourd'hui.
3. **Simulation, barème actuel** (annexe § 2 ; nouveau joueur, 4 semaines, gemmes reportées avec un plafond de 100) :
   - L'**occasionnel** (≈ 300 blocs/semaine, le plus proche de la bêta réelle) gagne 18 à 22 💎 par semaine. Il n'atteint **jamais** l'Auto-Dig 6 (0 % en S1–S4) et plafonne au niveau 4 ou 5.
   - Le **casual** (≈ 650 blocs, deux fois la bêta réelle) atteint l'Auto-Dig 6 chez 2 % des joueurs en S1 et 82 % en S4.
   - Le **régulier** : 2 % en S1, 87 % en S4. L'**assidu** l'atteint toujours, et ses gemmes au-delà de 100 sont perdues en fin de saison.
4. **Effet de l'Auto-Dig sur le classement** (annexe § 4, comparaison entre AD ≤ 2 et AD 6 dès le début) :
   - Les blocs « à la main » augmentent de **+2 à +9 %**. L'écart est le plus fort pour l'occasionnel, car l'Auto-Dig l'aide pendant que sa pioche est émoussée.
   - Les pièces gagnées augmentent de +16 à +104 %, et la profondeur de +4 à +9 %.
   - L'Auto-Dig est donc un vrai avantage, mais limité, et il ne compte jamais seul pour le classement.
   - **Pas de pay-to-win aujourd'hui** : aucune gemme ni pièce ne s'achète en argent réel (achats simulés supprimés #11, lot de fragments #85 et VIP #130 OFF, boutique en gemmes fermée).
   - **Règle à garder** : tant que l'Auto-Dig se paie en gemmes ou en pièces, **ne jamais vendre de gemmes ni de pièces contre de l'argent**, et ne donner aucune gemme ni aucun Auto-Dig via le VIP.
5. **Barèmes comparés** (annexe § 3, part des joueurs à l'Auto-Dig 6 en S1 → S4) :

| Barème (niveaux 2→3 … 5→6) | Occasionnel | Casual | Régulier | Gemmes libres (casual, fin S4) |
|---|---|---|---|---|
| Actuel 4/8/18/35 💎 (65), remis à 0 | 0 % → 0 % | 2 % → 82 % | 2 % → 87 % | 20 |
| A. Courbe réduite 3/5/8/12 💎 (28), remis à 0 | 2 % → 53 % | 100 % → 100 % | 100 % → 100 % | 100 (plafond) |
| B. Mixte : prix actuels en 💎 **ou** 150 k/400 k/1 M/2,5 M 🪙 | 2 % → 2 % | 100 % → 100 % | 100 % → 100 % | 57 |
| C. Permanent (niveau gardé d'une saison à l'autre) | 0 % → 98 % | 2 % → 100 % | 2 % → 100 % | 100, puis plus aucun usage |
| **D. Recommandé : 3/5/8/12 💎 ou 100 k/300 k/800 k/2 M 🪙, remis à 0** | 2 % → 55 % | 100 % → 100 % | 100 % → 100 % | 100 (plafond) |

### C. Proposition chiffrée (rien n'est appliqué)

1. **Auto-Dig, barème D** : les niveaux 2→3, 3→4, 4→5 et 5→6 coûtent **3, 5, 8 et 12 💎 (28 au lieu de 65)**, ou au choix **100 000, 300 000, 800 000 et 2 000 000 🪙**. Le nombre de niveaux (6) et l'effet (+1 dégât/s) ne changent pas : c'est le plafond anti-bot #25.
   - Pourquoi réduire la courbe : avec ≈ 300–500 blocs par semaine, un joueur bêta gagne ≈ 15–35 💎. Le barème D le mène à l'Auto-Dig 6 en quelques jours de jeu, au lieu de jamais.
   - Pourquoi l'option en pièces : elle donne un usage aux millions de pièces de fin de saison (ton compte : 14 M) sans créer de pénurie de gemmes. Ses prix ne sont accessibles qu'une fois Pioche, Sac et Chance bien avancés.
   - Pourquoi garder la remise à 0 hebdomadaire : elle garde la course de début de saison équitable entre anciens et nouveaux. Le barème C (permanent) rend les gemmes inutiles dès la 2e semaine et avantage durablement les anciens.
   - Point d'attention : si les coûts des niveaux hauts sont multipliés par 5 (proposition du 09/12, § 6.2), les prix en pièces de l'Auto-Dig restent cohérents, car ils ne se paient qu'en fin de progression. À revoir seulement si les pièces deviennent rares.
2. **Utilité des gemmes, sans pénurie artificielle** :
   - Gemmes libérées par le barème D : arbres de la pioche (605 + 605 💎, permanents) et futur village avancé.
   - Proposition village (à valider séparément, aucune valeur n'est appliquée) : seulement les bâtiments **avancés**, par exemple la maison niveau 2–3 et les décorations rares, avec une petite part de gemmes (5 à 20 💎). Il n'y aurait **jamais** de gemmes pour l'accès de base (terrain, maison niveau 1, premières parcelles).
   - Plafond de report de 100 💎 : inchangé. Avec le barème D, l'assidu le touche ; le relever à 150 seulement si un usage village existe.
3. **Migration équitable** :
   - Mise en service **un lundi à 00:00** (début de saison) : l'Auto-Dig de tout le monde est remis à 0 à ce moment-là, donc personne ne perd un niveau ni un achat.
   - Aucune reprise de gemme. Les gemmes en poche et les niveaux des arbres de la pioche sont conservés.
   - Aucun remboursement rétroactif des semaines passées : chaque semaine a déjà été consommée et remise à 0. Si tu souhaites un geste, je propose au plus 1 crédit unique de 10 💎 par compte actif au moment du changement, à décider (question 4).
   - Technique : une nouvelle version du catalogue des améliorations (#69, prix en gemmes éditables, versionnés, retour arrière par republication). Le prix en pièces des niveaux 3→6 a besoin d'un petit développement (prix en gemmes **ou** en pièces, contrôlé par le serveur et par le registre de gemmes), avec des tests, un changelog joueur et une décision appliquée une seule fois.

### D. Données réelles (copie `.backup` de la production du 19/12 ≈ 21:50 UTC, agrégats anonymes, copie supprimée)

- 8 comptes avec sauvegarde. Registre de gemmes : `off`. Boutique en gemmes : fermée.
- Niveaux d'Auto-Dig dans les dernières sauvegardes (S50–S51) : 5, 4, 4 et 2, et 0 pour les autres comptes.
- Gemmes trouvées depuis la création : 128 pour le compte le plus actif (2 435 blocs, soit 5,3 %), 2 à 21 pour les autres comptes.
- Missions graduées : 0 💎 versée. Série quotidienne : 0 à 7 💎 par compte depuis le 07/12.
- Arbres de la pioche : seul un compte a acheté des niveaux (capacité 2, vitesse 2 = 30 💎).

### E. Fichiers, tests, procédure

- `tools/balance/autodig-gems-129-sim.js` (nouveau) : annexe du 19/12. Reproduire : `node tools/balance/autodig-gems-129-sim.js --runs 60 --seasons 4` (≈ 1 min, base temporaire dans `/tmp`).
- `tools/balance/economy-sim.js` : deux options facultatives, inactives par défaut : `rules.autodigCoinAlt` (prix alternatif en pièces d'un niveau en gemmes) et `options.keepAutodig` (niveau conservé à la saison suivante).
- `test/autodig-gems-129-sim.test.js` (nouveau) : neutralité des options, Auto-Dig 6 sans gemme avec le prix en pièces, niveau conservé seulement sur option.
- **Limites** :
  - Les profils casual, régulier et assidu jouent plus que la bêta réelle. L'occasionnel est le plus représentatif.
  - Les missions du simulateur suivent l'ancien tirage du navigateur (4 à 7 💎/semaine simulées, 0 en réalité) : la situation réelle est donc **un peu plus dure** que simulée.
  - Le joueur simulé n'achète pas d'arbres de pioche et achète l'Auto-Dig dès que possible.

### F. Décisions demandées au propriétaire

1. **Barème de l'Auto-Dig** : (a) **D — 3/5/8/12 💎 ou 100 k/300 k/800 k/2 M 🪙, remis à 0 chaque saison (recommandé)** ; (b) A — courbe réduite sans option en pièces ; (c) B — prix actuels avec option en pièces ; (d) C — niveau permanent ; (e) autres valeurs.
2. **Date** : à un début de saison. Le lundi 28/12 est recommandé pour ne pas changer les règles pendant la semaine de Noël ; le 21/12 est possible si tu préfères.
3. **Gemmes dans le village avancé** : à étudier plus tard (5 à 20 💎, bâtiments avancés uniquement), ou jamais ? Recommandation : à étudier plus tard, après le barème D.
4. **Geste de migration** : aucun (recommandé, personne ne perd rien), ou 10 💎 une seule fois par compte actif ?
5. Les questions 1 à 7 du 09/12 (§ 8) restent ouvertes. La question 3 (coûts ×5 sur les niveaux hauts) est compatible avec le barème D.

### G. Reste à réaliser

Rien dans ce ticket d'étude sans GO. Après le GO sur la question 1, une livraison dédiée suivra : catalogue #69 v2, prix en pièces des niveaux en gemmes, tests, changelog joueur `feature` avec la disponibilité au lundi choisi, et une décision appliquée une seule fois.

### H. Intégration (19/12/2026)

- Branche `docs/129-reequilibrage-gameplay` (`996949a`). **SHA sur `develop` : `fb4d460`**, fusion `--no-ff` avec un arbre identique à celui de la branche testée.
- **Tests locaux** : `npm test` **1739/1739** ; sans fichier de clé IA (`HOME=$(mktemp -d) npm test`) **1739/1739**. `node scripts/check-player-changelog.js` : 71 entrées valides, aucune ajoutée.
- **GitHub Actions** : run [50548506218](https://github.com/ReC82/Dig/actions/runs/50548506218) sur `fb4d460` → **success**.
  - À signaler, sans lien avec ce ticket : le run précédent [50543992152](https://github.com/ReC82/Dig/actions/runs/50543992152) (`8bb66f6`, rapport #121) a échoué par **dépassement de la limite de 8 minutes** de l'étape « Tests automatisés ». Les 1736 tests étaient verts ; la suite dure ≈ 8,1 min sur le runner. Il faudra relever cette limite ou paralléliser, dans un ticket CI.
- **Version servie** : `/api/version` = `1.0.0+50ab543`, inchangée. Aucun déploiement, car aucun fichier servi aux joueurs ne change.

## Suite du 21/12/2026 — GO du propriétaire : Auto-Dig barème D

- Décision : [commentaire du 21/12 13:57 UTC](https://github.com/ReC82/Dig/issues/129#issuecomment-7914391549) — « option D Auto-Dig (3/5/8/12 gemmes OU 100k/300k/800k/2M pièces), activation au reset du 28/12, pas de compensation, étudier gemmes village avancé ultérieurement. Pas de nouvelle demande GO sur ce périmètre. Autres barèmes non arbitrés distincts. »

### A. État réel

**Déployé en production (SHA `f15aec0`) — nouveau barème programmé, actif automatiquement au reset de saison du lundi 28/12/2026 à 00:00 UTC (01:00 à Bruxelles).** Jusque-là, le jeu garde les prix actuels (4/8/18/35 💎). Classement : **Après lancement** (confort de progression).

### B. Ce qui change pour les joueurs (à partir du 28/12)

- Niveaux 2→3, 3→4, 4→5, 5→6 de l'Auto-Dig : **3, 5, 8, 12 💎** (28 au lieu de 65), **ou au choix 100 000, 300 000, 800 000, 2 000 000 🪙**.
- Niveaux 0→1 et 1→2 (800 et 3 000 🪙), nombre de niveaux (6) et effet (+1 dégât/s, plafond anti-bot #25) : inchangés. Remise à 0 chaque saison : conservée. Aucune compensation, aucune gemme retirée ni ajoutée.
- Carte Auto-Dig de l'écran Amélios : bouton « Améliorer 💎 3 » et, juste dessous, un bouton « ou 💰 100K » (même largeur, pas de texte en plus). Chaque bouton est grisé si le joueur n'a pas de quoi payer.
- 🔜 Bientôt : annonce « Un Auto-Dig plus accessible » publiée dès aujourd'hui (sans montant ni date). Nouveauté du changelog (`2026-12-28-autodig-gemmes-ou-pieces`, `availableAt` 28/12 00:00 UTC, `replacesSoon: autodig-accessible`) : publiée et Bientôt archivé au moment de l'activation.

### C. Changements techniques

- `server/upgradeCatalog.js` :
  - champ facultatif `coinAlt` (prix au choix en pièces) pour les niveaux payés en gemmes : validé (longueur, entier 0–10 M, interdit sur un niveau sans gemmes), comparé, publié et annulé comme les autres champs du barème #69 ;
  - `checkPurchase` accepte `pay: 'coins'` : le prix en pièces annoncé par le jeu doit être celui publié (sinon 409 `stale_price` + barème à jour) ;
  - `OWNER_DECISIONS` / `applyOwnerDecisions` : décision `issue129-autodig-bareme-d` appliquée **une seule fois** à partir du 28/12 00:00 UTC, en publiant une **nouvelle version** du barème (v2 en production). Elle n'est jamais rejouée (`admin_config_decisions`), elle est écartée si les prix en gemmes de l'Auto-Dig ont été changés depuis le panel, et un brouillon du panel est conservé. Vérifiée au démarrage puis chaque minute (`server/index.js`, désactivable par `DIG_UPGRADE_DECISIONS=0`).
- `server/gemLedger.js` (registre de gemmes #49, aujourd'hui `off`) : un niveau payé en pièces (bit du niveau dans `upgrades.autodig_coin_mask` de la sauvegarde, remis à 0 avec la saison) n'est pas débité en gemmes, seulement s'il a un prix en pièces publié.
- Jeu : `public/js/upgrades.js` (coût, `canAfford(id, pay)`, `buy(id, pay)`, confirmation serveur), `public/js/main.js` (deux boutons), `public/js/save.js`, `public/css/style.css`, textes FR/EN/NL/ES + pilote italien (`i18n/it.json`, `public/js/locales/it.js`, sans IA).
- Panel (🛠 Améliorations) : champ « ou 🪙 » sous chaque prix en gemmes, affiché dans la liste (« 3 💎 ou 100 000 🪙 »). Retour arrière : « Revenir à cette version… » sur la v1.
- `server/news.js` : décision Bientôt `issue129-soon-autodig-2026-12-21`.
- Tests : `test/autodig-bareme-d-129.test.js` (7 tests : valeurs du GO, validation, date, unicité, rollback sans rejeu, choix du panel conservé, confirmation en pièces, registre, client) ; parcours `test/e2e/autodig-bareme-d-129.e2e.js` (320 / 390 / PC).

### D. SHA, tests, procédure

- Branche `feature/129-autodig-bareme-d` (`9f8342a`). **SHA sur `develop` : `f15aec0`** (fusion `--no-ff`, arbre identique à la branche testée).
- **Tests locaux** : `npm test` **1812/1812** ; `HOME=$(mktemp -d) npm test` **1812/1812** ; release `f15aec0` **1812/1812**. `node scripts/check-player-changelog.js` : 83 entrées valides (1 ajoutée).
- **GitHub Actions** : run [50829554864](https://github.com/ReC82/Dig/actions/runs/50829554864) sur `f15aec0` → **success**.
- **Version servie** : `/api/version` = `1.0.0+f15aec0` sur les deux domaines.
- Parcours e2e (serveur de test, port 3129, barème D publié sur la base de test) : deux boutons, « ou 💰 100K », niveau 3 payé 3 💎 puis niveau 4 payé 300 000 🪙 (gemmes intactes, niveau marqué), niveau 5 inaccessible → deux boutons grisés, aucun débordement ni erreur JS à 320, 390 et 1280 px.
- Reproduire : `npm test -- test/autodig-bareme-d-129.test.js` ; e2e : voir l'en-tête du fichier.

### E. Recette UX (captures réelles 320 / 390 / PC, base de test)

- Tenu : actions visibles sans texte ajouté ; hiérarchie (gemmes = bouton plein, pièces = bouton contour secondaire) ; prix compact (100K, 2M) ; états grisés lisibles ; aucun débordement ; carte à peine plus haute.
- Limite : à 320 px, le nom « Auto-Dig » passe sur deux lignes (comme avant, la colonne boutons prend la même largeur). Aucune illustration nouvelle nécessaire (pictogramme existant).

### F. Déploiement

- Copie de la production : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après démarrage de la release ; la décision n'agit pas avant la date (catalogue v1) ; essai forcé au 28/12 sur la copie → v2 exacte (3/5/8/12, 100 k…2 M), suspensions existantes (Fragments, Reroll) inchangées. Copie supprimée.
- `main` avancé en avance rapide `ed8a7e8 → f15aec0`, `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261221-163549-pre-deploy-f15aec0.sqlite`, santé et version OK.
- Après : 200 + `1.0.0+f15aec0` sur dig.lodygames.com et dig.lodylands.com, `quick_check` ok, empreintes joueurs identiques à la sauvegarde, journal sans erreur, annonce Bientôt n° 118 publiée.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep ed8a7e8` + redémarrage ; après le 28/12, le barème se remet depuis le panel (« Revenir à cette version… » v1) sans redéploiement.
- Aucun drapeau modifié (`beta-flags-audit` non concerné).

### G. Test fonctionnel à faire par le propriétaire (à partir du lundi 28/12, après 01:00)

1. 🔔 → 🔜 Bientôt (dès maintenant) : « Un Auto-Dig plus accessible ».
2. Le 28/12 : Amélios → carte Auto-Dig. Acheter les niveaux 1 et 2 en pièces (800 puis 3 000).
3. Niveau 3 : deux boutons « Améliorer 💎 3 » et « ou 💰 100K ». Payer en gemmes → −3 💎. Niveau 4 : payer avec « ou 💰 300K » → −300 000 🪙, gemmes inchangées.
4. Le niveau 6 coûte 12 💎 ou 2M. 🔔 → Nouveautés : « Auto-Dig : moins de gemmes, ou des pièces » ; l'annonce Bientôt a disparu.
5. Panel → 🛠 Améliorations : version 2 « GO du propriétaire du 21/12/2026 (#129)… ».

### H. Décisions

- Aucune décision utilisateur nécessaire pour ce lot (GO complet, pas de nouvelle demande sur ce périmètre).
- Restent distinctes et non arbitrées (inchangées) : gemmes du village avancé (à étudier plus tard, selon le GO) et les questions 1 à 7 de l'étude du 09/12.

`Changelog-joueur` : entrée `2026-12-28-autodig-gemmes-ou-pieces` (feature, major, `availableAt` 2026-12-28T00:00:00Z, `replacesSoon: autodig-accessible`). API IA : aucun appel IA.
