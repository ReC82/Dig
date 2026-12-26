# Ticket #134 — Revente volontaire des matériaux de l'inventaire contre des pièces

Lien : https://github.com/ReC82/Dig/issues/134 · branche `feature/134-revente-materiaux`

---

# Mise à jour du 26/12/2026 (2) — Barème accessible appliqué, bombe liée au matériau d'origine

Ticket #134 — « [P1][Économie] Appliquer barèmes A/A/B et corriger compatibilité des bombes » :
https://github.com/ReC82/Dig/issues/134. Commentaire traité : ton GO « 1A matériaux, 2A runes, 3B bombes, 4 oui »
(https://github.com/ReC82/Dig/issues/134#issuecomment-8091335271).

## 1. État réel

**Déployé en production (`8be73c7`, 26/12 à 13:10) et actif pour tous les inscrits — en attente de ta recette.**

## 2. Ce qui change pour le joueur

- **19 matériaux** au barème A. Pierre : achat 600 (avant 1 000), revente 300 (avant 400). Le fer météorique (30 000) et le
  cristal ancien (40 000) deviennent vendables, car leur revente passe sous le plafond de 50 000 par jour.
- **17 runes** au barème A, de Pierre 12 000 (avant 100 000) à Diamant 3 000 000 (avant 11 000 000).
- **Rune terre 4 000** (avant 45 000) et **rune argile 8 000** (avant 63 000).
- **4 bombes** au barème B : 3 500, 18 000, 120 000 et 500 000 (avant 5 000, 25 000, 150 000 et 600 000).
- **Nouvelle règle des bombes** : sur un bloc transformé par une rune, la bombe doit pouvoir détruire le matériau affiché
  **et** le matériau d'origine. Un diamant déguisé en terre demande donc une charge à gemmes.
- L'icône de bombe suit la même règle. Si aucune bombe en stock ne convient, elle est grisée ; la toucher ouvre la Boutique sur
  la bonne bombe, avec une phrase qui nomme le matériau d'origine.

Les tableaux complets sont dans l'étude ci-dessous (colonnes A pour les matériaux et les runes, B pour les bombes) ; seules
terre et argile en diffèrent.

**Inchangés** : plafond de revente, stocks, stock commun, achats passés, runes et bombes déjà possédées, classement, œufs,
avertissement des blocs légendaires (#179). Aucun stock ajouté, aucun verrou ni monnaie.

## 3. Pourquoi 4 000 et 8 000

- La progression est régulière : 4 000, 8 000, 12 000, puis 18 000 pour le grès.
- Chaque rune coûte plus que ses 10 matériaux : 1 000 à la revente et 2 000 à l'achat pour la terre, 1 250 et 2 500 pour l'argile.
- Un débutant gagne la rune de terre en 1 minute environ, celle d'argile en 3 minutes, celle de pierre en 4 minutes.

Écart de revenu maximal de la meilleure rune, par rapport aux bombes seules (barème appliqué) :

| Situation | Runes 4 000 / 8 000, ancienne règle | Runes 4 000 / 8 000, **nouvelle règle** |
|---|---|---|
| 122 m | −14 % | −20 % |
| 300 m | +51 % | **−5 %** |
| 500 m | +101 % | **−2 %** |
| 800 m | +58 % | **−1 %** |

Avec une pioche émoussée, l'ancienne règle aurait permis jusqu'à +173 %. Avec la nouvelle, les 340 combinaisons testées
(17 runes, 10 situations, avec et sans revente illimitée) sont toutes perdantes. 3 000 / 6 000 et 5 000 / 9 000 seraient sûrs
aussi ; ton hypothèse 4 000 / 8 000 donne la progression la plus régulière.

**Sur une saison** (3 h par jour, choix parfait, à 800 m), le maximum théorique passe de 860 à 586 millions de pièces : la
correction de la règle réduit davantage l'abus que la baisse des prix ne l'augmente.

**Reste vrai** : les bombes seules, moins chères, rapportent un peu plus qu'avant en profondeur (+9 % au maximum à 500 et
800 m). C'est l'effet du barème B que tu as choisi.

## 4. Serveur et fichiers

- `server/accessiblePrices134.js` : la table et la décision `issue134-accessible-prices-2026-12-26`. Elle est appliquée une seule
  fois, en une transaction ; si un seul prix ne peut pas être exact, aucun ne change. Le panel garde la main ensuite.
- `server/bombs.js` : contrôle avant tout débit. Une marque de rune incomplète ou illisible est refusée.
- `public/js/bombs.js` : même règle pour l'icône et la Boutique, textes FR/EN/NL/ES.
- `tools/balance/accessible-prices-134-sim.js` : section 5 bis. Résultats : `2026-12-26_ticket-134-simulations-appliquees.md`.
- Changelog joueur : `2026-12-26-prix-accessibles` (✨ nouveauté). Bientôt : aucune annonce n'existait, rien à archiver.

## 5. Tests

- **Tests locaux** : profil CRITIQUE, 282/282 fichiers, 2160/2160 tests verts en 14 min 24 s (arbre `6763ba6d5034`). `develop`
  et la release ont le même contenu : preuve réutilisée, rien relancé.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/51943898241 (suite complète, success) ; develop
  https://github.com/ReC82/Dig/actions/runs/51945484990 (success) ; main
  https://github.com/ReC82/Dig/actions/runs/51945743517 (résultat dans le commentaire du ticket).
- **Parcours navigateur** (320, 390, PC) : 21/21, dont une requête forcée refusée par le serveur sans débit.
- Nouveau fichier `test/accessible-prices-134.test.js` : toutes les paires affiché × origine × bombe, décision unique,
  annulation en bloc, retour arrière, boucles économiques. Le test #146 qui figeait l'ancienne règle a été mis à jour.
- Procédure : `node scripts/validate.js`, puis `node test/e2e/accessible-prices-134.e2e.js` sur un serveur de test.

## 6. Déploiement

- Branche `feature/134-baremes-appliques`, `develop` et production : `8be73c7`. Version servie : `1.0.0+8be73c7` sur les deux domaines.
- Sauvegarde vérifiée : `dig-20261226-131030-pre-deploy-8be73c7.sqlite`.
- Essai préalable sur une copie de la base réelle : 40 objets aux prix exacts, décision non rejouée au second démarrage.
- Après déploiement : 15 tables de joueurs identiques à la sauvegarde, base saine, aucune erreur au démarrage.

**Retour arrière** : les prix sont en base, donc revenir au code précédent ne les annule pas. Il faudrait alors remonter tout de
suite les runes terre et argile à 45 000 et 63 000 dans le panel, sinon l'ancien contournement redeviendrait rentable. Procédure
complète, testée : `docs/OPERATIONS.md`, section « Barème accessible ».

## 7. Test à faire en jeu (5 minutes)

1. Boutique → Matériaux : pierre à 600. Runes : terre 4 000, argile 8 000, pierre 12 000. Bombes : 3 500, 18 000, 120 000, 500 000.
2. Active une rune (par exemple Pierre) et mine : tant que le bloc d'origine convient à ta bombe, elle fonctionne comme avant.
3. Quand l'icône de bombe est grisée sur un bloc transformé, touche-la : la Boutique s'ouvre sur la bonne bombe et indique le
   matériau d'origine. Rien n'est débité.
4. Inventaire → Vendre une pierre : 300 pièces, plafond du jour toujours à 50 000.

Classement : **Après lancement**.

## 8. Recette UX et API IA

- Captures relues : explication à 320, 390 et PC ; mine et rayon Matériaux à 390. Pas de débordement, explication visible sans
  défiler, aucun texte ajouté sur l'écran de minage. U13 et U14 : aucun nouvel objet ni mécanisme à illustrer ou animer.
- API IA : aucun appel.

## 9. Choix faits seul

- La bombe doit détruire les **deux** matériaux, et pas seulement celui d'origine : sinon un pétard aurait pu détruire une terre
  changée en diamant.
- Le barème complet est appliqué en base, sans exception : aucun prix n'avait été personnalisé dans le panel.

## 10. Limites

- Le matériau d'origine vient de la sauvegarde du joueur, comme le bloc lui-même depuis le début. Un joueur qui falsifierait sa
  sauvegarde pourrait toujours mentir sur son bloc ; cette limite existait avant et n'est pas élargie.
- Les gains sont simulés avec un choix parfait. Non testé sur un téléphone réel.
- Le stock commun reste presque vide : comme demandé, je n'y ai pas touché.

## 11. Nettoyage

Dossier de session supprimé (34,4 Mo, copies de la base comprises), worktree de release supprimé, worktree du ticket supprimé après
intégration. Aucun échec. Audit des drapeaux : aucun changement, 0 ligne à examiner.

## 12. Décisions et suite

Aucune décision nécessaire. **Bilan conseillé vers le 31/12**, après 4 à 5 jours : achats de runes et de bombes par joueur,
ventes et achats de matériaux, plafond du jour atteint ou non, part de blocs bombardés au-delà de 500 m. Si les bombes sont trop
utilisées en profondeur, la charge à minerai est le premier prix à revoir.

---

# Mise à jour du 26/12/2026 — Matériaux, runes et bombes accessibles : étude chiffrée (rien d'appliqué)

Commentaires du propriétaire traités : https://github.com/ReC82/Dig/issues/134#issuecomment-8090303596 (matériaux trop chers)
et https://github.com/ReC82/Dig/issues/134#issuecomment-8090330168 (premières runes et bombes trop chères).

## 1. État réel

**Étude livrée, en attente de ton arbitrage. Aucun prix, plafond, stock ni compte modifié ; rien à déployer** (la production
reste sur `4bd09ef`). Tu as demandé de ne rien changer avant ta décision : c'est donc une exception voulue à la règle « livré
actif » (#139).

## 2. Réponses à tes questions

1. **Pierre : le problème est d'abord la pénurie, ensuite le prix.** Le stock commun entier contient **12 pierres et rien
   d'autre**. Depuis l'ouverture il y a eu **1 vente** réelle (23 pierres) et **1 achat** (11 pierres). Sur 7 jours, les
   joueurs ont obtenu 686 pierres et en ont consommé 598, surtout au village. Baisser le prix aide, mais ne remplit pas le stock.
2. **La pierre se raréfie bien en profondeur** : environ 110 par heure de jeu entre 30 et 80 m, 23 entre 200 et 400 m,
   9 à 15 au-delà de 700 m. Les blocs y sont surtout bien plus longs à casser.
3. **La rune Pierre est donc le vrai remède** : c'est la seule source garantie quand la boutique est vide. Elle coûte
   aujourd'hui 10 000 pièces par pierre, dix fois le prix boutique.
4. **Les runes sont hors de portée des débutants.** À 30–80 m, un joueur occasionnel gagne environ 3 000 pièces par minute :
   la rune Pierre lui demande 33 minutes de minage, soit près de trois jours à 12 minutes par jour. Un joueur régulier vers
   300 m la paie en 4 minutes, un avancé en moins d'une minute.
5. **Les premières bombes sont moins bloquantes** : 2 minutes pour le pétard, 8 pour la bombe de roche au même stade.
   En dessous de 30 m (450 pièces par minute), il faut par contre 11 et 55 minutes.

### Deux défauts trouvés dans les prix actuels

- **Fer météorique et cristal ancien sont invendables** : ils se revendent 60 000 et 76 000 pièces, plus que le plafond de
  50 000 par jour, et une vente qui dépasse est refusée en entier. Les deux barèmes proposés corrigent ce point.
- **Les bombes se remboursent déjà en grande profondeur.** À partir d'environ 500 m, sauter les blocs les plus longs fait gagner plus
  de pièces que la bombe n'en coûte : jusqu'à +19 % de revenu à 500 m et +66 % à 800 m pour un joueur qui choisit
  parfaitement. Avec une rune de terre active, tout bloc devient destructible au **pétard**, et le gain maximal monte à +82 %
  puis +164 %. Ces blocs ne comptent pas au classement, mais les pièces gagnées sont réelles.

## 3. Barèmes proposés

### Matériaux (achat / revente)

| Matériau | Actuel | **A — accessible (recommandé)** | B — prudent |
|---|---|---|---|
| terre meuble | 450 / 180 | 200 / 100 | 300 / 120 |
| argile | 500 / 200 | 250 / 125 | 400 / 160 |
| **pierre** | 1 000 / 400 | **600 / 300** | 800 / 320 |
| grès | 1 300 / 520 | 750 / 375 | 1 000 / 400 |
| granite | 2 500 / 1 000 | 1 200 / 600 | 1 700 / 680 |
| charbon | 3 100 / 1 240 | 1 500 / 750 | 2 200 / 880 |
| obsidienne | 2 500 / 1 000 | 2 000 / 1 000 | 2 400 / 960 |
| minerai de fer | 4 700 / 1 880 | 2 500 / 1 250 | 3 500 / 1 400 |
| quartz | 5 600 / 2 240 | 3 000 / 1 500 | 4 200 / 1 680 |
| minerai d'or | 14 000 / 5 600 | 7 500 / 3 000 | 10 000 / 4 000 |
| minerai d'argent | 15 000 / 6 000 | 10 000 / 4 000 | 13 000 / 5 200 |
| minerai de platine | 15 000 / 6 000 | 15 000 / 6 000 | 15 000 / 6 000 |
| rubis | 51 000 / 20 400 | 25 000 / 10 000 | 35 000 / 14 000 |
| émeraude | 60 000 / 24 000 | 35 000 / 14 000 | 45 000 / 18 000 |
| saphir | 60 000 / 24 000 | 40 000 / 16 000 | 50 000 / 20 000 |
| améthyste | 60 000 / 24 000 | 50 000 / 20 000 | 55 000 / 22 000 |
| diamant | 60 000 / 24 000 | 60 000 / 24 000 | 60 000 / 24 000 |
| fer météorique | 150 000 / 60 000 | 75 000 / 30 000 | 100 000 / 40 000 |
| cristal ancien | 190 000 / 76 000 | 100 000 / 40 000 | 125 000 / 50 000 |

Les gemmes, aujourd'hui presque toutes au même prix, redeviennent progressives, et le diamant garde sa valeur. La revente vaut
40 à 50 % de l'achat : un aller-retour fait toujours perdre au moins la moitié.

### Runes (10 blocs) et effort

Effort = minutes de minage seul, sans revente. Débutant : occasionnel à 30–80 m. Régulier : 1 h par jour, 200–400 m. Avancé :
3 h par jour, au-delà de 700 m.

| Rune | Actuel | **A (recommandé)** | B | Débutant : actuel → A | Régulier : actuel → A | Avancé : actuel → A |
|---|---|---|---|---|---|---|
| terre meuble | 45 000 | 45 000 | 45 000 | 15 min, inchangé | 2 min, inchangé | 22 s, inchangé |
| argile | 63 000 | 63 000 | 63 000 | 21 min, inchangé | 3 min, inchangé | 31 s, inchangé |
| **pierre** | 100 000 | **12 000** | 20 000 | 33 → 4 min | 4 min → 31 s | 50 → 6 s |
| grès | 130 000 | 18 000 | 28 000 | 43 → 6 min | 6 min → 46 s | 1 min → 9 s |
| granite | 270 000 | 30 000 | 50 000 | 89 → 10 min | 12 → 1 min | 2 min → 15 s |
| charbon | 310 000 | 40 000 | 65 000 | 1,7 h → 13 min | 13 → 2 min | 3 min → 20 s |
| obsidienne | 420 000 | 55 000 | 90 000 | 2,3 h → 18 min | 18 → 2 min | 3 min → 27 s |
| minerai de fer | 470 000 | 70 000 | 110 000 | 2,6 h → 23 min | 20 → 3 min | 4 min → 35 s |
| quartz | 560 000 | 90 000 | 140 000 | 3,1 h → 30 min | 24 → 4 min | 5 min → 45 s |
| minerai d'or | 1 400 000 | 250 000 | 400 000 | 7,7 → 1,4 h | 60 → 11 min | 12 → 2 min |
| minerai d'argent | 2 200 000 | 400 000 | 650 000 | 12 → 2,2 h | 1,6 h → 17 min | 18 → 3 min |
| minerai de platine | 3 100 000 | 600 000 | 1 000 000 | 17 → 3,3 h | 2,2 h → 26 min | 26 → 5 min |
| rubis | 5 100 000 | 1 200 000 | 2 000 000 | 28 → 6,6 h | 3,6 h → 51 min | 42 → 10 min |
| émeraude | 7 500 000 | 1 600 000 | 2 800 000 | 41 → 8,8 h | 5,4 → 1,1 h | 62 → 13 min |
| saphir | 8 800 000 | 2 000 000 | 3 300 000 | 48 → 11 h | 6,3 → 1,4 h | 73 → 17 min |
| améthyste | 10 000 000 | 2 500 000 | 4 000 000 | 55 → 14 h | 7,1 → 1,8 h | 83 → 21 min |
| diamant | 11 000 000 | 3 000 000 | 5 000 000 | 60 → 16 h | 7,8 → 2,1 h | 1,5 h → 25 min |

La baisse n'est pas uniforme : divisée par 8 à l'entrée, par moins de 4 pour le diamant. La progression commence à la rune
Pierre. **Terre et argile restent volontairement à leur prix** : une rune de terre bon marché rendrait n'importe quel bloc
destructible au pétard dès 300 m (gain maximal de −54 % aujourd'hui à +97 % dans l'essai le plus bas, rune à 5 000 et
pétard à 1 500).

### Bombes

| Bombe | Actuel | A | **B (recommandé)** | Débutant : actuel → B | Régulier : actuel → B | Avancé : actuel → B |
|---|---|---|---|---|---|---|
| Pétard de terrassier | 5 000 | 2 500 | **3 500** | 2 → 1 min | 13 → 9 s | 2 s |
| Bombe de roche | 25 000 | 12 000 | **18 000** | 8 → 6 min | 1 min → 46 s | 12 → 9 s |
| Charge à minerai | 150 000 | 90 000 | **120 000** | 49 → 39 min | 6 → 5 min | 1 min → 59 s |
| Charge à gemmes | 600 000 | 400 000 | **500 000** | 3,3 → 2,7 h | 26 → 21 min | 5 → 4 min |

| Gain maximal de revenu avec des bombes seules | Actuel | A | B |
|---|---|---|---|
| 122 m | 0 % | +1 % | 0 % |
| 300 m | +3 % | +9 % | +4 % |
| 500 m | +19 % | +43 % | +29 % |
| 800 m | +66 % | +98 % | +80 % |

Le même prix pour tous ne peut pas être à la fois très bas pour un débutant et dissuasif à 800 m. D'où une baisse modérée.

### Coût typique des recettes, tout acheté en boutique (matériaux seuls)

| Recette | Actuel | A | B |
|---|---|---|---|
| Forge Pierre +1, barème actif (150 pierres, 30 charbons, 10 fers) | 290 000 | 160 000 | 221 000 |
| Forge Pierre +1 en pierres d'affinité, v3 (#180/#183) | 54 800 | 28 000 | 40 000 |
| Forge Pierre +1 à +5, v3 | 756 600 | 387 000 | 552 600 |
| Pierre d'affinité Pierre / Diamant | 11 200 / 78 600 | 6 000 / 69 000 | 8 400 / 73 200 |
| Lingot de fer (#181) | 17 200 | 9 000 | 12 700 |
| Clé de vieille caisse / bois / fer (#182) | 22 200 / 46 900 / 79 600 | 12 000 / 24 000 / 42 000 | 16 700 / 33 900 / 58 100 |
| Bâtiment Forge | 334 000 | 168 000 | 239 000 |
| Monuments : pierre / fer / or (toute la communauté) | 389 000 / 678 000 / 1 790 000 | 219 000 / 343 000 / 917 000 | 298 000 / 486 000 / 1 256 000 |

## 4. Risques contrôlés

- **Rune puis revente** : les pièces d'un bloc transformé restent celles du bloc d'origine, la rune n'en ajoute aucune.
  Revendre les 10 matériaux fait perdre au moins 75 % du prix (A) ou 84 % (B).
- **Bombe puis revente** : un bloc bombardé ne donne pas de pièces, et chaque bombe coûte plus que la revente de n'importe
  quel matériau qu'elle détruit.
- **Clés et lingots** : une clé coûte au moins 12 000 pièces de matériaux (A) pour un coffre qui en contient 191 à 458 en
  moyenne. Ni lingot ni pierre d'affinité ne se revendent.
- **Report d'une saison à l'autre** : borné par le plafond, environ 350 000 pièces en 7 jours dans tous les barèmes.
- **Revenu des débutants** : tout revendre rapporte aujourd'hui trois fois plus que miner à 30–80 m (9 600 contre 3 000 par
  minute, avant plafond). A ramène ce rapport à moins de deux. Contrepartie : vendre est un peu moins attirant, donc le stock commun se
  remplira surtout grâce aux surplus.
- **Classement et œufs** : inchangés. Blocs bombardés non classés, blocs transformés sans œuf fossile. Aucun argent réel en jeu.
- **Coffres (#147)** : leurs prix ne bougent pas ; les bombes et runes qu'ils donnent parfois vaudraient moins en pièces.
- **Stocks et achats passés** : conservés, aucun remboursement ni reprise prévu.

## 5. Méthode, vérifications et limites

- Outil : `tools/balance/accessible-prices-134-sim.js <copie de la base>` (3 s, lecture seule, refuse la base de production) ;
  60 joueurs simulés pour chacun des 4 profils. Tableaux complets : `2026-12-26_ticket-134-simulations-accessibles.md`.
- Test : `test/accessible-prices-134-sim.test.js`, qui vérifie qu'aucun barème proposé n'ouvre de boucle.
- `node scripts/validate.js` : profil STANDARD, 11/280 fichiers, **102/102 verts** en 26 s (arbre `17e4672c5c95`). La suite complète est
  lancée par GitHub Actions ; son résultat est donné dans le commentaire du ticket.
- Branche `docs/134-bareme-accessible`, intégrée dans `develop`. Aucun déploiement : aucun fichier du jeu ne change.
- **Limites** : les données réelles sont minces (4 joueurs actifs cette saison, à 12, 62, 142 et 802 m ; soldes de 5 600 pièces
  à 62 m et 11 300 à 142 m). Les efforts sont donc simulés, et supposent que toutes les pièces vont à l'achat. Les gains de bombes sont
  des maximums théoriques. L'effet d'une baisse sur le nombre de ventes n'est pas prévisible avec une seule vente observée.
- Impact sur les joueurs : aucun. Changelog joueur : aucun (étude). Bientôt : aucune annonce, rien n'est encore autorisé.
  API IA : aucun appel. Recette UX : sans objet, aucun écran modifié.

## 6. Choix faits seul

- Deux barèmes plutôt qu'une longue liste, avec une recommandation mixte : matériaux et runes A, bombes B.
- Rune Pierre à 12 000, dans ta fourchette de 10 à 20 000 : c'est l'ordre de grandeur du solde réel observé à 142 m.
- Achat de la pierre à 600, dans ta fourchette de 500 à 800, soit la moitié du prix d'une pierre obtenue par rune.

## 7. Décisions demandées au propriétaire

1. **Matériaux** : A (pierre 600 / 300), B (800 / 320) ou inchangé ? *Recommandé : A.*
2. **Runes** : A (Pierre 12 000 → Diamant 3 M), B (20 000 → 5 M) ou inchangé ? *Recommandé : A.*
3. **Bombes** : A (2 500 / 12 000 / 90 000 / 400 000), B (3 500 / 18 000 / 120 000 / 500 000) ou inchangé ? *Recommandé : B.*
4. **Rune de terre + pétard** : faire dépendre la bombe du bloc d'origine et non de son apparence ? *Recommandé : oui.* Le
   contournement existe déjà ; c'est un changement de règle, donc à toi de choisir.

Un « GO 1A 2A 3B 4 oui » suffit. Les deux anciennes questions restent sans urgence : la première (gemmes au-dessus de 24 000)
tombe si tu choisis A ou B ; la limite d'achat de 200 par jour reste en réserve.

## 8. Reste à faire

Après ta réponse : décision tarifaire unique (même mécanisme que le 19/12), entrée de changelog joueur, tests et déploiement.
Classement : **Après lancement**.

---

# Mise à jour du 20/12/2026 — Barème « ancré » et plafond quotidien de revente (déployés et actifs)

Commentaires du propriétaire traités : recette du 19/12 (https://github.com/ReC82/Dig/issues/134#issuecomment-7867408902 :
boutique validée sur téléphone, UX validée, étude économique à garder ouverte) et **GO du 19/12**
(https://github.com/ReC82/Dig/issues/134#issuecomment-7867563411 : barème ancré validé intégralement, plafond quotidien de
revente 50 000 pièces/joueur réglable dans le panel et activé avant la hausse, garde-fous contrôlés avec les prix ×10
actuels, atomicité et cumul multi-appareils, plafond restant et remise à zéro affichés, stocks et historique préservés,
aucune autre hausse des gemmes et aucun changement des runes ni des bombes).

## 1. État réel

**Déployé en production (SHA `d90abc4`) et actif pour tous les inscrits — en attente de recette.** Aucun drapeau
modifié (revente et boutique étaient déjà publiques).

## 2. Ce qui change pour le joueur

- **Nouveaux prix** (revente / achat, en pièces), colonne « D ancré » de l'annexe du 18/12, appliqués tels quels :

| Matériau | Revente | Achat | | Matériau | Revente | Achat |
|---|---|---|---|---|---|---|
| terre meuble | 180 | 450 | | quartz | 2 240 | 5 600 |
| argile | 200 | 500 | | obsidienne | 1 000 | 2 500 |
| pierre | 400 | 1 000 | | minerai d'argent | 6 000 | 15 000 |
| grès | 520 | 1 300 | | minerai de platine | 6 000 | 15 000 |
| granite | 1 000 | 2 500 | | rubis | 20 400 | 51 000 |
| charbon | 1 240 | 3 100 | | émeraude, diamant, saphir, améthyste | 24 000 | 60 000 |
| minerai de fer | 1 880 | 4 700 | | fer météorique | 60 000 | 150 000 |
| minerai d'or | 5 600 | 14 000 | | cristal ancien | 76 000 | 190 000 |

- **Plafond quotidien de revente : 50 000 pièces par joueur et par jour**, remis à zéro **à minuit (heure de Belgique)**.
  Collection → 🎒 Inventaire affiche : « Plafond du jour : encore X pièces de ventes possibles sur 50 000. Remise à zéro
  à minuit (heure de Belgique), dans 23 h 04 min. » ; plafond atteint : « reviens après minuit, dans … ».
- Le formulaire « Vendre » ne propose jamais plus que le plafond ne permet (ex. 200 pierres → « Le plafond du jour
  permet d'en vendre 125 au plus », bouton « Tout (125) »). Textes FR/EN/NL/ES ; l'intro ne dit plus « quelques pièces ».
- Changelog joueur : `server/content/changelog/2026-12-20-revente-nouveaux-prix.json` (✨ feature, major, inscrits,
  lien Collection). Pas de `replacesSoon` : l'annonce Bientôt « boutique-ressources » a déjà été livrée le 17/12.

## 3. Serveur (`server/materialSale.js`)

- Décision unique `issue134-anchored-prices-daily-cap-2026-12-19` (`admin_config_decisions`), exécutée au démarrage
  **après** les décisions runes/bombes, en UNE transaction : (1) plafond 50 000 activé d'abord (gardé si le panel en
  avait déjà un), (2) prix de vente puis d'achat des 19 matériaux sans prix propre (un prix saisi au panel l'emporte),
  (3) **garde-fou** : instantané des prix de toutes les runes et bombes avant/après ; si un seul bougeait (planchers
  « revente × 10 + 1 » / « revente max + 1 »), tout est annulé et retenté au prochain démarrage. Jamais rejouée ensuite
  (un retour au barème par défaut depuis le panel reste). Journal `material_sale_audit` + ligne de décision.
- Plafond = **jour civil de Bruxelles** (au lieu de 24 h glissantes : le propriétaire demandait un plafond
  « quotidien » à « reset explicite »), calculé dans la transaction de vente à partir de toutes les ventes réelles du
  compte, **quel que soit l'appareil** (SQLite sérialise les écritures) ; une vente qui dépasserait le reste est refusée
  **en entier**, sans aucun effet (pièces, stock, stock commun, journal). La vue joueur renvoie `capLeftCents`,
  `capUsedCents`, `capResetAt` ; le refus `daily_cap` renvoie aussi `capResetAt`.
- Garde-fous avec les prix ×10 actuels (contrôlés en prod copie et en test) : aucune rune ni bombe ne bouge ; marge
  énorme (rune de pierre 100 000 pour un plancher de 4 001 ; charge à gemmes 600 000 pour un plancher de 24 001). Avec
  le plafond de saisie de la revente (100 000/u), **aucun prix de revente saisissable ne peut plus atteindre un
  plancher** de rune ou de bombe actuel.
- Rien n'est supprimé ni réécrit : stocks personnels, stock commun, ventes et achats passés intacts (aucune vente ni
  achat réel au 20/12 avant déploiement).
- Panel 🎅 Monuments → 💰 Revente : libellé « Plafond quotidien de revente par joueur, en pièces (remis à zéro à minuit,
  heure de Belgique ; vide = aucun) » — modifiable comme avant.

## 4. SHA, tests

- Branche `feature/134-revente-materiaux` : `50f7031` ; **develop / production : `d90abc4`**.
- Nouveau `test/material-prices-134.test.js` (7 tests) : table = annexe (lecture de la colonne du rapport), décision
  unique, cap avant prix, runes/bombes inchangées après les décisions ×10, panel prioritaire, refus en bloc si un
  plancher bougeait, minuit belge hiver/été/jour du changement d'heure, cumul de deux « appareils », refus entier sans
  effet, lendemain, interface 4 langues.
- `npm test` sans clé IA (HOME temporaire) : **1751/1751** sur la branche et sur la release `d90abc4`.
- Navigateur (serveur de test 3101, base de test, compte synthétique) : 390×844 FR, 1280×900 EN, 320×640 NL, 390×844 ES —
  texte du plafond, « Tout (125) », message de limite, aucune erreur JS ni débordement ; vente réelle de 125 pierres par
  l'interface = 50 000,00 pièces, puis « Plafond du jour atteint… », stock commun +125.
- GitHub Actions : develop https://github.com/ReC82/Dig/actions/runs/50556642096 **succès** ; main https://github.com/ReC82/Dig/actions/runs/50559205221 **succès**.

## 5. Déploiement

- Copie de la base de prod (port 3122) : santé 200, version `d90abc4`, décision appliquée (plafond 5 000 000 centimes,
  19 prix), empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  identiques, quick_check ok ; copie supprimée.
- `main` avancé 736fc58 → d90abc4 ; `scripts/deploy.sh` : sauvegarde vérifiée
  `~/backups/dig/dig-20261220-012544-pre-deploy-d90abc4.sqlite`, santé et version OK.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+d90abc4` ; journal :
  « Décision issue134-anchored-prices-daily-cap-2026-12-19 appliquée : plafond 5000000, 19 prix, gardés : aucun », aucune
  erreur ; quick_check ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement ; invité 390/1280 sans erreur JS.
- Retour arrière : code → `git -C /home/ubuntu/Dig reset --keep 736fc58` + redémarrage ; barème → panel 💰 Revente (vider
  les prix = barème 2 %/50 %, vider le plafond = aucun). La décision n'est jamais rejouée après un changement du panel.

## 6. Test fonctionnel à faire par le propriétaire (en jeu, téléphone)

1. Collection → 🎒 Inventaire : la ligne « Plafond du jour : encore 50 000,00 pièces… Remise à zéro à minuit (heure de
   Belgique), dans … » apparaît sous l'intro.
2. « Vendre » sur la pierre : prix unitaire 400,00 ; si tu as plus de 125 pierres, « Le plafond du jour permet d'en vendre
   125 au plus » et « Tout (125) ».
3. Vends quelques unités : les pièces augmentent du total exact, le plafond restant baisse d'autant (aussi depuis un
   second appareil après reprise de la partie).
4. Boutique 🛒 → Matériaux : achat pierre 1 000, gemmes 60 000 ; revente affichée 400 / 24 000.
5. Runes et bombes : prix inchangés (ex. rune de pierre 100 000, charge à gemmes 600 000).
6. Panel 🎅 Monuments → 💰 Revente : plafond 50 000 et prix propres visibles, modifiables.
Résultat attendu : revente plafonnée à 50 000/jour, aucun autre prix modifié. Classement : **Après lancement**
(économie bêta), non bloquant MVP.

## 7. Choix techniques faits seul

- **Valeurs absolues de l'annexe**, pas la formule recalculée : depuis le ×10 des runes/bombes du 18/12, la formule
  « ancrée » donnerait ×10 (pierre 4 000, gemmes 240 000), ce que le propriétaire exclut (« pas de hausse supplémentaire
  gemmes »). Le test vérifie que la table du code est mot pour mot celle du rapport.
- **Jour civil de Bruxelles** plutôt que 24 h glissantes pour le plafond : « quotidien » + « reset explicite » → une heure
  unique et simple (minuit) ; le plafond n'avait jamais été actif, aucune transition.
- Refus **entier** au-delà du plafond (pas de vente partielle) : le prix confirmé par le joueur reste le prix payé ;
  l'interface limite d'avance la quantité.
- Prix et plafond déjà saisis au panel prioritaires sur la décision (convention des décisions uniques).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire pour cette livraison. Restent ouvertes (déjà posées, non bloquantes) :
1. Gemmes au-delà de 24 000 : seulement après avoir relevé ou scindé la charge à gemmes (#146/#147) — GO à part.
2. Limite d'achat sur 24 h (prête, éteinte) : à garder en réserve (recommandé) ou à activer si la boutique se vide.

## 9. Reste à faire

- Observer une semaine (panel 💰 Revente : ventes, stock commun, achats, plus gros vendeur) avant toute autre hausse.
- L'étude économique reste ouverte comme demandé (ticket non clôturé).

---

# Mise à jour du 18/12/2026 — Boutique en onglets (déployée) + étude des barèmes des matériaux (rien d'appliqué)

Commentaire du propriétaire traité : https://github.com/ReC82/Dig/issues/134#issuecomment-7836158534 (GO UX à déployer
sans attendre l'arbitrage des tarifs ; GO d'étude des barèmes, aucune valeur appliquée sans GO ; aucun achat réel ni
dépense IA).

## 1. État réel

**Déployé en production (SHA `0c1064b`) — en attente de recette** pour la Boutique en onglets. **Étude des barèmes
livrée, rien d'appliqué** : prix inchangés (revente 2 %, achat 50 % de la récompense de base), aucun drapeau changé.

## 2. Ce qui change pour le joueur (Boutique 🛒 de l'en-tête)

- **Vrais onglets exclusifs** : 🧱 Matériaux · 🔮 Runes · 💣 Bombes · ⛏ Pioche · 💎 Gemmes · ⚡ Boosts. Un seul contenu
  affiché ; plus de longue page à ancres. Matériaux/Runes/Bombes n'apparaissent que si le serveur les ouvre au compte
  (inscrits) ; Pioche seulement si la pioche à charges est active. Premier rayon disponible à la première ouverture,
  puis le dernier rayon choisi est gardé pour la session. Téléphone : barre d'onglets collée en haut, défilable au
  doigt, onglet actif ramené à l'écran ; PC : onglets centrés sur deux lignes. Clavier : ← → Début Fin.
- **Accès directs conservés** et dirigés vers le bon rayon : bombe grisée → 💣 Bombes (formulaire de la bombe
  compatible) ; compteur de rune → 🔮 Runes ; « Recharger » de la pioche → ⛏ Pioche ; 🛒 Acheter du village et des
  monuments → 🧱 Matériaux, matériau ouvert et **quantité préremplie**, toujours avec confirmation ; promotion des
  gemmes et guide « Où dépenser quoi ? » → 💎 Gemmes. Second appui sur 🛒 = **retour à l'écran d'origine**.
- **Solde utile au rayon** sous les onglets : 🪙 pièces (Matériaux, Runes, Bombes), 🪙 + 💎 (Pioche : arbres en gemmes,
  recharges en pièces), 💎 (Gemmes), rien pour Boosts (euros). Retirés : « Solde actuel », titres qui répétaient le nom
  de l'onglet, guide des boutiques hors du rayon Gemmes.
- **Barre du bas** : quand la Boutique (ou Profil, Paramètres) est ouverte, plus aucun onglet du bas n'apparaît
  sélectionné (avant : « Collection » restait surligné sous la Boutique ouverte depuis le village/les monuments).
  L'onglet d'origine reste mémorisé pour le retour.
- Textes FR/EN/NL/ES (+ pilote italien). Changelog joueur : `server/content/changelog/2026-12-18-boutique-onglets.json`
  (feature, minor, tous). Aucune annonce Bientôt concernée (amélioration livrée directement ; la révision des tarifs
  est une étude, pas un développement autorisé).

Fichiers : `public/js/main.js` (`SHOP_TABS`, `renderShop`, `_openShopTab`, `_selectShopTab`, `_renderShopPanel`,
`_shopBalanceHtml`, barre du bas), `public/js/materialShop.js`, `public/js/ads.js`, `public/css/style.css`,
`public/js/i18n.js`, `i18n/it.json` + `public/js/locales/it.js`, tests.

## 3. Étude des barèmes (annexe chiffrée)

Annexe : `docs/claude-reports/2026-12-18_ticket-134-simulations-baremes.md` · outil
`tools/balance/material-price-134-sim.js <copie>` (vrai code serveur sur copie temporaire). Conclusions :

1. Les prix sont dérisoires parce qu'indexés sur la récompense de base à 1 m, alors qu'un bloc rapporte × (1 + 5 %/m)
   × Sac : une pierre cassée à 650 m rapporte ≈ 770 pièces, se revend 0,10.
2. **Exemples du propriétaire (pierre 5 000/2 500, grès 7 500/3 750, diamant 600 000/300 000)** : les planchers
   anti-boucle déjà codés feraient **monter d'office toutes les runes et les 4 bombes** (charge à gemmes 60 000 →
   300 000 ; rune de diamant 1,1 M → 3 M) ; revendre une saison de matériaux = 169 % des pièces de la saison d'un
   occasionnel ; 4 h d'Auto-Dig hors ligne à 100 m ≈ 2 à 7 M pièces ; diamant 300 000 refusé par le plafond de saisie
   (100 000/u).
3. **Barème D « ancré » recommandé** : revente = 40 % du plus petit de (rune ÷ 10 ; bombe la moins chère compatible),
   achat = 2,5 × revente → pierre 400/1 000, grès 520/1 300, charbon 1 240/3 100, or 5 600/14 000, gemmes 24 000/60 000.
   Aucune rune ni bombe ne bouge ; revente d'une saison = 3–8 % des pièces des joueurs actifs, ≈ 27 % pour un
   occasionnel. Applicable dans le panel (prix propres), sans code.
4. **Report intersaison** (pièces remises à 0, inventaire permanent) : montant reporté = pièces × revente/achat,
   limité par le stock commun, **indépendant du niveau des prix** ; 11,3 M pièces → 4,5 M reportés à rapport 0,4. Seul
   garde-fou efficace : plafond quotidien de revente (prêt, éteint) et/ou limite d'achat 24 h (prête, éteinte), à
   activer AVANT toute hausse.

## 4. SHA, tests

- Branche `feature/134-revente-materiaux` : `beec0e0` (+ rapport) ; **`develop` : `0c1064b`** (fusion, arbre identique
  au SHA testé).
- Tests locaux : `npm test` **1663/1663** sur l'arbre exact, sans clé IA (HOME temporaire), deux fois (worktree du
  ticket et worktree de release `0c1064b`). Nouveau `test/shop-tabs-134.test.js` (8 tests : onglets, un seul panneau,
  rayons serveur, clavier, accès directs, solde, barre du bas, langues, outil d'étude). Tests ajustés : ads, bombes,
  runes, pioche, guide des boutiques (anciennes ancres remplacées par les onglets).
- Navigateur (serveur de test, port 3101, base de test) : **84/84 contrôles** en 390×844, 1280×900 et 320×640 —
  6 rayons, Matériaux par défaut, un seul panneau, chaque onglet rempli, solde pièces/gemmes/rien, clavier, retour à
  Collection, rayon mémorisé, raccourci village → Matériaux quantité 5 puis achat confirmé (12,50 débités), bombe →
  Bombes, rune → Runes, recharge → Pioche, retour au minage, libellés EN/NL/ES, aucun débordement, aucune erreur JS.
- **GitHub Actions** `develop` `0c1064b` : https://github.com/ReC82/Dig/actions/runs/50280118532 — 1er passage
  **échec** sur `rate-limit.test.js` « sauvegarde cloud : 429 au-delà de RATE_SAVE_MAX par compte… » (401 au lieu de
  200 ; test d'un autre ticket, non touché ici, vert en local deux fois) ; **relancé : succès** (instabilité connue du
  fichier rate-limit, signalée). `main` : voir la section 5.

## 5. Déploiement

- Copie de la base de production démarrée en release (port 3122) : santé ok, version `1.0.0+0c1064b`, aucune décision
  appliquée, empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  **identiques** ; copie supprimée.
- `main` avancé en avance rapide `9ed0ec1 → 0c1064b` ; `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261218-121443-pre-deploy-0c1064b.sqlite`, npm ci inutile, santé + version ok.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+0c1064b` ; journal sans
  erreur ; `quick_check` ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement ; essai invité en
  production 390 et 1280 px : onglets Pioche/Gemmes/Boosts (Matériaux/Runes/Bombes réservés aux inscrits), un seul
  panneau, retour ok, aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 9ed0ec1` + redémarrage (aucune migration, aucun drapeau).
- Aucun achat réel, aucune dépense IA, aucun drapeau changé (`beta-flags-audit` non nécessaire).

## 6. Test fonctionnel à faire par le propriétaire (en jeu)

1. Téléphone, compte inscrit : ouvrir **Collection**, puis 🛒 : la Boutique s'ouvre sur 🧱 Matériaux, **Collection
   n'est plus surlignée en bas** ; solde 🪙 sous les onglets.
2. Toucher 🔮 Runes, 💣 Bombes, ⛏ Pioche, 💎 Gemmes, ⚡ Boosts : **un seul contenu à la fois**, solde adapté (pièces ;
   pièces + gemmes ; gemmes ; rien). Fermer (🛒) puis rouvrir : le dernier rayon est gardé.
3. Village ou monument → « 🛒 Acheter » sur une ligne manquante : rayon Matériaux, matériau ouvert, quantité
   préremplie ; **Annuler** (aucun achat réel nécessaire) ; 🛒 → retour au village/monument.
4. Au minage, bombe grisée (bloc compatible, sans bombe) → rayon Bombes ; compteur de rune → Runes ; « Recharger » de
   la pioche → Pioche. 🛒 → retour au minage.
5. PC 1280 : mêmes étapes ; langues EN/NL/ES dans Paramètres : noms d'onglets traduits.
Attendu : aucun texte en double, aucun débordement, retour toujours à l'écran précédent. Classement : **Après
lancement** (confort UX), barème : **Après lancement** (décision économique).

## 7. Choix techniques faits seul

- **Rayon ⛏ Pioche ajouté** (non cité dans la liste du propriétaire) : les arbres de réserve/vitesse et les recharges
  n'entraient ni dans Gemmes ni dans Boosts ; un rayon à part garde le raccourci « Recharger » direct. Masqué si la
  pioche à charges est éteinte.
- Rendu **paresseux** : seul le rayon affiché interroge son module (un appel serveur au lieu de trois à chaque
  ouverture) ; les onglets serveur se révèlent dès la réponse (mise en cache) ; un rayon refusé bascule sur le premier
  disponible. Rayon mémorisé en `sessionStorage` (aucune donnée serveur).
- Barre du bas : classe `hdr-view-open` (CSS) plutôt que retirer `.active`, pour ne rien changer au calcul du retour.
- Pilote italien : 2 libellés traduits par la session (aucun appel d'IA externe).

## 8. Décisions demandées au propriétaire

1. **Barème des matériaux** : (a) garder l'actuel ; (b) **appliquer le barème D « ancré » (recommandé)** — pierre
   400/1 000, grès 520/1 300, gemmes 24 000/60 000, sans toucher runes ni bombes ; (c) vos exemples (font monter
   d'office runes et bombes, revente > minage pour les occasionnels) ; (d) autre niveau, à simuler.
2. **Garde-fou intersaison, avant toute hausse** : activer un plafond quotidien de revente — **recommandé 50 000
   pièces/jour/joueur** — et/ou la limite d'achat de 200 unités/matériau/24 h ? (Recommandé : plafond de revente seul,
   limite d'achat en réserve.)
3. Gemmes plus chères que 24 000 en revente : seulement en relevant d'abord la charge à gemmes (60 000) ou en la
   scindant — à décider avec #146/#147 si souhaité.

## 9. Reste à faire

- Appliquer le barème choisi (panel 🎅 Monuments → 💰 Revente, prix propres par matériau) après GO, plafond de revente
  activé d'abord ; observer une semaine.
- Stabiliser `test/rate-limit.test.js` (sauvegarde cloud, 401 intermittent en CI) — hors périmètre, à traiter avec #111.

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
