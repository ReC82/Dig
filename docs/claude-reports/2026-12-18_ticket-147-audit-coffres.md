# Ticket #147 — Coffres : audit économique et nouveaux consommables rares

- Ticket : [#147 — [P1] Coffres — audit économique et nouveaux consommables rares](https://github.com/ReC82/Dig/issues/147)
- Session du 18/12/2026 (DIGORCH), branche `docs/147-audit-coffres`
- Annexe chiffrée (générée) : [2026-12-18_ticket-147-simulations.md](2026-12-18_ticket-147-simulations.md)
- Outil : `tools/balance/chest-audit-147.js` · tests : `test/chest-audit-147.test.js`

## 1. État réel

**Étude livrée, intégrée dans `develop` (`97ef56d`). Rien n'est déployé et aucune valeur du jeu n'a changé** :
ni réglage, ni table de coffre, ni prix, ni code servi aux joueurs, comme le demande le ticket
(« aucun changement de coins avant arbitrage »). Aucune dépense d'IA.

Classement : **Après lancement**. Cette étude est prioritaire mais secondaire ; elle ne bloque aucun chantier en cours.

## 2. L'essentiel en 8 points

1. **Les « 154 pièces » ne sont pas un bug.** C'est un tirage normal de la vieille caisse (ligne 80–180).
   - Les montants des coffres de la mine sont **fixes** depuis la création du jeu (80 à 1 200 pièces).
   - Ils ne dépendent ni de la profondeur, ni du Sac, ni du Cœur d'or, ni des boosts.
   - Un bloc ordinaire, lui, reçoit tout cela. Exemple : le profil réel le plus avancé (≈ 600 m, Sac 12, Cœur d'or 2) gagne en moyenne ≈ 39 000 pièces par bloc.
   - Le coffre vaut donc **0,004 bloc**, et les coffres de la mine pèsent **0,1 %** de ses pièces.
2. **Aucune double application aujourd'hui, mais aucun multiplicateur non plus.**
   - Les coffres (mine et boutique) n'appliquent **aucun** multiplicateur de pièces.
   - Le bonus du jour (#68) les exclut explicitement.
   - Le seul lien est indirect : un boost ×2/×3 gagné dans un coffre multiplie les blocs **suivants**.
3. **Appliquer simplement les multiplicateurs (options B/C) ne règle rien.**
   - Au mieux ×6 sur 80–1 200, soit 1 000 à 4 000 pièces : toujours **< 0,1 bloc** à 600 m.
   - L'option B (y compris les boosts) ajoute en plus un risque de chaîne : le boost d'un coffre multiplie le coffre suivant.
4. **Seule une indexation sur la progression redonne de la valeur.** Les montants doivent être exprimés en « blocs équivalents ».
   - Le barème #129 (3–6 / 5–10 / 10–20 blocs) coûte **+15 à +22 %** de pièces sur une saison et **+26 à +35 %** à l'état stable.
   - En effet, les coffres représentent ≈ **9 %** des blocs, bien plus que ne le supposait l'idée initiale.
   - **Barème modéré recommandé (D′) : 1–2 / 2–4 / 4–8 blocs**, soit **+5 à +8 %** sur une saison.
   - Un coffre en bois vaut alors 1 à 4 blocs, au lieu de 0. Exemples : ≈ 1 200 pièces à 75 m, 6 500 à 250 m, 43 000 à 600 m.
5. **Les coffres de la boutique sont presque abandonnés.**
   - 38 ouvertures en 14 jours, contre ≈ 960 coffres rares ouverts surtout début novembre pour les fragments, avant #49.
   - Le **coffre simple publié rend 92 % de son prix** en pièces (au-dessus de l'avertissement de 80 %, sous le refus à 100 %). C'est une loterie quasi gratuite.
   - Le coffre rare rend 31 % et l'antique 14 %. Pour un joueur avancé, leurs prix fixes ne représentent plus rien (< 1 bloc pour le simple).
6. **Runes et bombes dans les coffres : faisable sans toucher aux autres lots.**
   - Probabilités infimes : 0,05 à 1 % par ligne, au plus ≈ 1,8 % de chance d'obtenir un consommable par coffre.
   - Leur poids est **pris sur la ligne « pièces » principale** : fragments, boosts, objets de collection et gros lots gardent exactement leur probabilité.
   - Valeur attendue : + 3 à 700 pièces-équivalent par coffre, soit ≈ **1 consommable pour 1 000 blocs** minés.
7. **Point technique décisif : les coffres de la mine sont tirés dans le navigateur.**
   - Les stocks de runes et de bombes sont, eux, **serveur seulement**.
   - Il faudra donc une **réclamation serveur vérifiée**, comme les blocs festifs #103.
   - Les coffres de la boutique sont déjà tirés par le serveur et peuvent recevoir ce loot en premier.
8. **Exclusions conservées** :
   - jamais d'œuf (#135) ni d'objet d'événement ou de souvenir (#56) dans un coffre ;
   - jamais de rune d'un matériau non découvert ;
   - bombes et runes désactivées dans le panel ⇒ la ligne retombe sur des pièces.

## 3. Données réelles (copie en lecture seule de la base du 18/12, agrégats anonymes)

| Élément | Valeur relevée |
|---|---|
| Tables de coffres publiées | `reward_table_versions` **v2** du 10/11 (« équilibrage frag »), inchangée depuis |
| Coffres de la mine (v2) | vieille caisse 80–180 (50) · 200–400 (30) · 1 fragment (1) ; bois 300–600 (40) · boost ×2 3 min (20) · 1 fragment (2) ; fer 600–1 200 (30) · boost ×3 5 min (25) · 2 fragments (4) |
| Coffres de la boutique (v2) | simple **800** : 500–600 (63,4 %) · boost ×2 5 min (21,1 %) · 2 000–3 500 (14,1 %) · 1 fragment (1,4 %) ; rare **15 000** ; antique **80 000** (5/saison) |
| Gemmes dans les coffres de la mine | 0 (règles économiques v1) |
| Réglages | `coin_gain_multiplier` = 1, `fragment_drop_multiplier` = 1 |
| Comptes actifs (sauvegarde < 14 j) | 5 — profondeurs ≈ 10 / 70 / 210 / 270 / 600 m, Sac 0 à 12 |
| Coffres trouvés / blocs détruits | 7 à 9 % (8,5 à 9,2 % selon le moteur à ≥ 75 m) |
| Coffres de la boutique ouverts | 1 132 depuis le 30/10 (7 comptes) ; **38 sur les 14 derniers jours** (simple 30, rare 4, antique 4) |
| Runes (#144, courbe du 17/12) | commun 4 500–13 000 · peu-commun 27 000–56 000 · rare 140 000–310 000 · épique/légendaire 510 000–1 100 000 |
| Bombes (#146, barème) | pétard 500 · roche 2 500 · minerai 15 000 · gemmes 60 000 |

Copie créée par `sqlite3 .backup`, interrogée en lecture seule puis supprimée à la fin de la session. Aucun pseudo ni
aucune donnée personnelle n'est repris ici (profondeurs arrondies).

## 4. Inventaire des multiplicateurs de pièces (code du 18/12)

| Multiplicateur | Valeur | Bloc ordinaire | Coffre de la mine | Coffre de la boutique |
|---|---|---|---|---|
| Sac (amélioration) | 1 + 0,3 × niveau (×4,6 au niveau 12) | ✅ permanent | ❌ | ❌ |
| Cœur d'or (relique) | +15 / 30 / 50 / 75 / 100 % | ✅ permanent | ❌ | ❌ |
| Réglage admin `coin_gain_multiplier` | 1 | ✅ | ❌ | ❌ |
| Boost temporaire (coffre, pub, gemmes 30 min) | ×2 ou ×3, durée ajoutée (#47) | ✅ | ❌ | ❌ |
| Bonus du jour des missions (#68) | +1 à +25 % | ✅ | ❌ (exclu explicitement) | ❌ |
| Souvenirs et trophées « % pièces » (#81, #100) | % additif, sans plafond depuis le 06/12 | ✅ (sur le brut) | ❌ | ❌ |
| Profondeur | × (1 + 0,05 × (prof − 1)) : ×30 à 600 m | ✅ | ❌ | ❌ |

Ordre réel d'un bloc (`public/js/blockTrace.js`, #133) : `⌈base × profondeur × Sac × Cœur × réglage × boost × jour⌉`, puis
la part % des souvenirs sur le brut. Rien n'est appliqué deux fois aujourd'hui. **Risques si l'on multiplie les coffres :**
- ajouter les boosts (option B) : le boost ×3 d'un coffre de fer triplerait les coffres suivants (chaîne coffre → boost → coffre) ;
- ajouter le bonus du jour : contraire à la règle #68 ;
- ajouter les souvenirs : % sans plafond depuis le 06/12, donc aucune borne ;
- appliquer le Sac **et** indexer sur un bloc déjà multiplié : double application. La référence doit être le bloc **de base**, et le multiplicateur s'applique une seule fois.

## 5. Options comparées pour les pièces des coffres de la mine

Définitions (toutes : jamais selon le solde, plancher = **tirage actuel avec le même nombre aléatoire**, donc personne ne
reçoit moins qu'aujourd'hui ; plafond 250 000 pour les options indexées) :

| Option | Calcul d'une ligne « pièces » |
|---|---|
| A. Actuel | U(min, max), fixe |
| B. Multiplicateur complet | U(min, max) × Sac × Cœur × boost actif × bonus du jour |
| C. Multiplicateur permanent | U(min, max) × Sac × Cœur |
| C½. Multiplicateur partiel | U(min, max) × (1 + (Sac × Cœur − 1) / 2) |
| D. Indexé #129 | U(3–6 / 5–10 / 10–20) × Réf(palier) × Sac × Cœur |
| **D′. Indexé modéré (recommandé)** | **U(1–2 / 2–4 / 4–8) × Réf(palier) × Sac × Cœur** |
| E. Par coffre, sans multiplicateur | U(9–18 / 15–30 / 30–60) × Réf(palier) |

`Réf(palier)` = valeur moyenne d'un bloc ordinaire **de base** (Chance 0, hors coffres) au palier de 25 m de la **profondeur
maximale de la saison** (étude #129) : stable, non manipulable, indépendante du bloc courant et du solde.

### 5.1 Exemples chiffrés : coffre en bois (moyenne des pièces d'un coffre, et « blocs » = valeur d'un bloc du même joueur)

| Profil | Bloc moyen | A actuel | C permanent | C½ | D #129 | **D′ modéré** | E |
|---|---|---|---|---|---|---|---|
| Débutant (10 m, Sac 0) | 7 | 290 (42 bl.) | 290 | 290 | 290 | **290** | 290 |
| Intermédiaire (75 m, Sac 6) | 852 | 290 (0,3 bl.) | 813 | 552 | 2 997 (3,5 bl.) | **1 199 (1,4 bl.)** | 3 211 |
| Avancé (250 m, Sac 10) | 5 390 | 290 (0,05 bl.) | 1 161 | 726 | 16 351 (3 bl.) | **6 540 (1,2 bl.)** | 12 263 |
| Max réel (600 m, Sac 12, Cœur 2) | 38 984 | 290 (0,007 bl.) | 1 736 | 1 013 | 108 178 (2,8 bl.) | **43 271 (1,1 bl.)** | 54 270 |
| Max théorique (Cœur 5) | 59 975 | 290 | 2 671 | 1 481 | 149 871 | **66 571 (1,1 bl.)** | 54 270 |

Vieille caisse et coffre en fer, toutes options et tous profils : annexe § 2. Le débutant est inchangé dans toutes les options :
à 10 m, un coffre vaut déjà 27 à 66 blocs, et le plancher garde le tirage actuel.

### 5.2 Inflation

| Option | État stable 75 m / 250 m / 600 m (pièces pour 100 blocs) | Saison simulée : occasionnel / casual / régulier / assidu |
|---|---|---|
| A. Actuel | 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| B. Complet (hors boost) | +6,3 / +1,7 / +0,4 % | +4,9 / −0,9 / +2,4 / +0,6 % |
| C. Permanent | +6,3 / +1,7 / +0,4 % | +2,9 / −0,3 / +1,2 / −0,8 % |
| C½. Partiel | +3,2 / +0,9 / +0,2 % | +0,9 / −1,1 / −1,0 / −0,2 % |
| D. #129 | +35 / +34 / +26 % | **+22 / +15 / +16 / +16 %** |
| **D′. Modéré** | **+11 / +13 / +11 %** | **+7,7 / +4,8 / +6,8 / +7,3 %** |
| E. Sans multiplicateur | +38 / +25 / +15 % | +20 / +11 / +13 / +12 % |

Écarts de moins de ±3 % sur une saison = bruit de simulation (100 joueurs par cas). L'état stable est plus élevé que la saison, car
il suppose le joueur déjà au palier ; une saison passe d'abord par les faibles profondeurs.

**Lien avec #129.** L'inflation y est déjà forte : un casual finit la saison avec ≈ 11 M de pièces inutilisées.
- Depuis, de nouveaux puits de pièces existent : runes (jusqu'à 1,1 M), bombes, village, boutique communautaire. L'argument « les pièces ne servent à rien » s'affaiblit.
- Augmenter les pièces des coffres reste un ajout net de pièces. C'est pourquoi **D′ est recommandé plutôt que D**.
- Recommandation : activer D′ **après** les puits de la phase 1 de #129 (plafond des recharges, coûts des niveaux hauts), ou en même temps.

## 6. Coffres de la boutique

| Coffre | Prix | Pièces rendues | Part du prix | Fragments moy. | Boost moy. |
|---|---|---|---|---|---|
| Simple | 800 | 736 | **92 %** | 0,01 | 1,1 min |
| Rare | 15 000 | 4 706 | 31 % | 0,15 | 1,8 min |
| Antique (5/saison) | 80 000 | 11 458 | 14 % | 0,64 | 2,1 min |

- Le coffre simple publié (v2, 10/11) rend 92 % de son prix. Le garde-fou de l'admin avertit à 80 % et refuse à 100 % : c'est permis, mais presque gratuit.
- Pour un joueur avancé, les trois prix valent moins d'un bloc : la boutique de coffres n'est plus ni un puits ni une tentation.
- **Indexation possible** (prix ET lignes « pièces » × F, ratio inchangé). F = valeur d'un bloc de référence du joueur ÷ celle d'un joueur de départ (25 m, Sac 3), au moins 1 :

| Profil | F | Simple / Rare / Antique |
|---|---|---|
| Débutant | 1 | 800 / 15 000 / 80 000 |
| Intermédiaire (75 m, Sac 6) | 10,8 | 8 656 / 162 300 / 865 602 |
| Avancé (250 m, Sac 10) | 59 | 47 227 / 885 497 / 4,7 M |
| Max réel (600 m, Sac 12, Cœur 2) | 391 | 312 454 / 5,9 M / 31 M |

Variante plus simple : garder les prix fixes et faire des coffres de la boutique le **canal des consommables rares** (§ 7), puisqu'ils
sont déjà tirés par le serveur.

## 7. Runes (#144) et bombes (#146) dans les coffres — cadrage (rien d'activé)

### 7.1 Tables proposées (probabilité par ouverture, poids pris sur la ligne « pièces » principale)

| Coffre | Lignes ajoutées | P(≥ 1 consommable) | Pièces moy. avant → après | Valeur consommables (prix boutique) | Valeur totale / prix |
|---|---|---|---|---|---|
| Mine — vieille caisse | pétard 0,5 % | 0,5 % | 191 → 191 | 3 | — |
| Mine — bois | pétard 1 %, bombe de roche 0,3 %, rune commune 0,2 % | 1,5 % | 290 → 284 | 29 | — |
| Mine — fer | bombe de roche 1 %, charge à minerai 0,3 %, rune peu commune 0,2 %, charge à gemmes 0,05 % | 1,5 % | 458 → 444 | 181 | — |
| Boutique — simple | pétard 1 %, bombe de roche 0,2 % | 1,2 % | 736 → 729 | 10 | 92,4 % |
| Boutique — rare | bombe de roche 1 %, charge à minerai 0,3 %, rune commune 0,3 % | 1,6 % | 4 706 → 4 594 | 95 | 31,3 % |
| Boutique — antique | charge à minerai 1 %, rune peu commune 0,5 %, charge à gemmes 0,2 %, rune rare 0,1 % | 1,8 % | 11 458 → 10 873 | 696 | 14,5 % |

- **Rythme** : ≈ 1 bombe et 0,14 rune pour 1 000 blocs minés, à partir de 75 m. Le profil réel le plus actif (≈ 2 400 blocs détruits au compteur) en aurait trouvé ≈ 2 à 3. C'est rare, sans remplacer l'achat.
- **Aucune rune épique ou légendaire** (510 000 à 1,1 M) ni rune spéciale : leur valeur ferait du coffre une loterie à gros lot.
- Valeur rendue : la boutique reste **sous 100 % du prix**, consommables compris (test automatique). Le coffre simple reste à 92 % : son barème de pièces est une question à part (§ 8, Q4).

### 7.2 Règles à implémenter après validation

- **Nouveaux types de ligne** dans les tables administrables (#37) : `bomb { item, qty }` et `rune { tier, qty }`.
  - Validés contre les catalogues #144/#146 ; même cycle brouillon → simulation → publication → retour arrière.
  - Le simulateur de l'admin affiche la valeur attendue (pièces + consommables au prix boutique) et refuse une table ≥ 100 % du prix.
- **Rune tirée** : un matériau **découvert** du palier, au hasard ; sinon un palier en dessous ; sinon la ligne « pièces ».
  - Les matériaux spéciaux désactivés (#144) sont exclus.
- **Bombe ou rune désactivée dans le panel**, ou drapeau `bombs`/`runes` non public : la ligne retombe sur la ligne « pièces ». Aucun stock réel n'est créé hors du public ; en avant-première, le stock de TEST est utilisé.
- **Crédit serveur atomique** dans le stock (`bomb_stock` / `rune_stock`, portée réelle), avec un journal en ajout seul (source = coffre) et une clé idempotente.
- **Coffres de la boutique (phase 1)** : `chestShop.rollChest` tire déjà côté serveur, on ajoute le crédit dans la même transaction.
- **Coffres de la mine (phase 2)** : le tirage reste reproductible (#35), mais la ligne consommable doit être **réclamée au serveur**.
  - Le serveur rejoue le tirage depuis la graine et le numéro de bloc de la sauvegarde, comme les blocs festifs #103.
  - Une seule réclamation par bloc (index unique). Un coffre cassé hors ligne ou par l'Auto-Dig suit la même règle que le reste du coffre.
- **Plafond de sécurité facultatif** : au plus N consommables par compte et par saison venant des coffres (proposé : 10).
- **Exclusions** : œufs (#135), objets d'événement et souvenirs (#56/#93), duels PvP (#126) : jamais. Aucune revente ni échange (règles #144/#146).

## 8. Décisions demandées au propriétaire

1. **Pièces des coffres de la mine** : quelle option ?
   - A (rien) ;
   - C½ (multiplicateur partiel, effet quasi nul) ;
   - **D′ indexé modéré 1–2 / 2–4 / 4–8 blocs (recommandé, +5 à +8 % de pièces)** ;
   - D #129 3–6 / 5–10 / 10–20 (+15 à +22 %) ;
   - E (sans multiplicateur).
2. **Multiplicateur** : Sac × Cœur d'or appliqué une seule fois, **jamais** boost, bonus du jour, souvenirs ni solde ? Recommandation : **oui**.
3. **Calendrier** : D′ avec ou après la phase 1 de #129 (plafond des recharges, coûts des niveaux hauts) ? Recommandation : **avec ou après, pas avant**.
4. **Coffres de la boutique** :
   - (a) garder les prix fixes et en faire le canal des consommables ;
   - (b) indexer prix et pièces × F (§ 6) ;
   - (c) en plus, ramener le coffre simple sous 80 % (ex. 500–600 → 400–500).

   Recommandation : **(a) maintenant, (b) avec la phase 2 de #129, (c) oui**.
5. **Loot runes/bombes** : valider les tables du § 7.1 (valeurs et probabilités), ou les ajuster ? Recommandation : **valider, en phase 1 dans les coffres de la boutique seulement**, puis en phase 2 dans les coffres de la mine (réclamation serveur).
6. **Rune obtenue** : matériau découvert du palier tiré au hasard (recommandé), ou « bon de rune » à échanger contre le matériau de son choix dans le palier ?
7. **Plafond par saison** de consommables venant des coffres : 10 (recommandé), autre valeur, ou aucun ?

## 9. Procédure de vérification (aucun test en jeu : rien n'a changé)

```bash
cd <worktree> && npm ci
node tools/balance/chest-audit-147.js --runs 100      # rapport complet (≈ 25 s), identique à l'annexe
node --test test/chest-audit-147.test.js               # 8 tests
```

**Test fonctionnel en jeu par le propriétaire** : aucun. Il suffit de lire le § 2 et de répondre aux questions du § 8.

## 10. Vérifications effectuées

- `node --test test/chest-audit-147.test.js test/rebalance-129-sim.test.js` : 12/12.
- Tests locaux : `npm test` **1651/1651** ; `HOME=$(mktemp -d) npm test` (sans fichier de clé IA) **1651/1651** sur l'arbre intégré `97ef56d`.
- GitHub Actions : run [50259680276](https://github.com/ReC82/Dig/actions/runs/50259680276) sur `develop` `97ef56d` → **success**.
- Version servie : `/api/version` = `1.0.0+f8d53e6`, inchangée (étude non déployée).
- Crochet ajouté à `tools/balance/economy-sim.js` : paramètre `boostMult` transmis à `rules.mineChestCoins`, **inactif par défaut**. Les résultats existants sont identiques (test #129 « crochets neutres » vert).
- Données réelles : copie de la base en lecture seule, agrégats uniquement, copie supprimée.
- Impact sur les données des joueurs : **aucun** (aucune écriture en production, aucun déploiement).

## 11. Choix techniques faits seul

- **Plancher = tirage actuel avec le même nombre aléatoire** (au lieu du minimum de la ligne, #129). Avec le minimum, l'indexation faisait **baisser** la moyenne du débutant (290 → 194 pour un coffre en bois). Avec le même tirage, personne ne reçoit jamais moins qu'aujourd'hui, et le tirage reste reproductible (#35).
- **Barème modéré D′ ajouté** : la fréquence réelle des coffres (≈ 9 % des blocs, mesurée en base et par le moteur) rend D trop inflationniste.
- **Valeur d'un consommable = son prix boutique** actuel, et moyenne du palier pour une rune tirée au hasard. C'est la mesure la plus prudente (borne haute).
- **Poids du loot pris sur la ligne « pièces » principale** : seule façon de préserver exactement le loot existant demandé par le ticket.
- **Profils** : dérivés des 5 comptes actifs, arrondis ; « max théorique » = Cœur d'or 5.

## 12. Restant à réaliser (après décisions)

- Pièces indexées des coffres de la mine : type de ligne `coins_indexed` (tables v3), calcul partagé navigateur/serveur, contrôle à la sauvegarde (plafond par coffre), fiche « Détail du bloc » (#133) et aperçu admin par profil.
- Phase 1 du loot : types de ligne `bomb`/`rune` dans les coffres de la boutique, crédit serveur, admin et simulation.
- Phase 2 : réclamation serveur du loot des coffres de la mine.
- Changelog joueur et annonce Bientôt : seulement quand le propriétaire aura autorisé le développement. Rien n'est annoncé aujourd'hui (étude seule).
