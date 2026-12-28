# Ticket #147 — Coffres : audit économique et nouveaux consommables rares

- Ticket : [#147 — [P1] Coffres — audit économique et nouveaux consommables rares](https://github.com/ReC82/Dig/issues/147)
- Session du 18/12/2026 (DIGORCH), branche `docs/147-audit-coffres`
- Annexe chiffrée (générée) : [2026-12-18_ticket-147-simulations.md](2026-12-18_ticket-147-simulations.md)
- Outil : `tools/balance/chest-audit-147.js` · tests : `test/chest-audit-147.test.js`

- **Session du 20/12/2026 (DIGORCH)** : réponse du propriétaire du 19/12 (« GO, toutes recommandations validées »),
  phase 1 implémentée et déployée, branche `feature/147-coffres-consommables` — section plus bas.
- **Session du 28/12/2026 (DIGORCH)** : GO « multiplicateur hebdomadaire », livré et déployé, branche `feature/147-tresors` — section ci-dessous.

## 28/12/2026 — Phase 2 livrée : bombes et runes rares dans les coffres trouvés en minant

### État réel

**EN LIGNE — BÊTA RÉELLE (tous)** — déployé en production (SHA `2b4f285`, 28/12 16:38), intégré dans `develop` au même SHA, branche `feature/147-tresors`. Classement : **Après lancement**.

Déjà livré : bombes et runes dans les coffres de la boutique (20/12), amélioration Trésors (validée le 28/12) → Cette session : bombes et runes dans les coffres trouvés en minant. Trésors, prix et coffres de la boutique ne sont pas modifiés.

### Ce que le joueur voit

- Un coffre trouvé en minant contient rarement une bombe ou une rune. Elle va directement dans son stock.
- **Boutique → 📦 Coffres → « Coffres trouvés en minant »** : les trois coffres de la mine, et leurs chances exactes en un toucher. Les pièces y sont montrées avec le multiplicateur Trésors du joueur.
- Réseau coupé : la fenêtre annonce « Bombe ou rune rare ! Elle arrive dans ton stock… ». L'objet est versé au retour, une seule fois.

### Tables publiées (version 4)

| Coffre | Lignes ajoutées | Chance totale | Pièces moyennes avant → après |
|---|---|---|---|
| Vieille caisse | pétard 0,5 % | 0,5 % | 191 → 191 |
| Coffre en bois | pétard 1 %, bombe de roche 0,3 %, rune commune 0,2 % | 1,5 % | 290 → 284 |
| Coffre en fer | bombe de roche 1 %, charge à minerai 0,3 %, rune peu commune 0,2 %, charge à gemmes 0,05 % | 1,55 % | 458 → 444 |

- Ce sont les probabilités du § 7.1 validées le 19/12, sans changement. Les prix #134 ont **baissé** depuis (pétard 3 500, bombe de roche 18 000, charge à minerai 120 000, charge à gemmes 500 000) : aucun ajustement n'était nécessaire.
- La chance est prise sur la première ligne de pièces. Fragments, boosts et seconde ligne de pièces sont identiques **tirage par tirage** (test sur 60 000 tirages).
- **Rythme attendu** : environ 1 bombe ou rune pour une descente de 1 000 m, 0,2 pour 200 m.
- **Poids économique**, au prix de la boutique : 1,4 % des pièces des blocs à 200 m, 0,25 % à 600 m. À 50 m, la part monte à 15,6 %, car les blocs y rapportent très peu ; cela ne représente que 0,04 objet par descente. Ces objets ne se revendent pas.
- Outil : `node tools/balance/mine-loot-147-sim.js`.

### Règles

- **Plafond commun** : 10 bombes ou runes de coffre par saison, boutique et mine ensemble (inchangé).
- **Rune** : un matériau déjà découvert, au hasard. Jamais épique ni légendaire.
- **Versement impossible** (plafond, objet suspendu, fonction fermée, rien de découvert) : le coffre rend sa première ligne de pièces, du montant qu'il aurait donné avant ce ticket.
- **Trésors** ne multiplie que les pièces : ni bombe ni rune, mais bien les pièces rendues à la place.
- **Toutes les ouvertures** sont concernées : à la main, Auto-Dig, clé, Rage. Elles passent par le même code.
- **Sans compte** : pas de stock, donc les pièces.

### Sécurité

- La page n'envoie que le numéro du bloc, sa profondeur et la rareté vue. Le serveur rejoue le tirage et choisit l'objet (`server/mineLoot.js`, `POST /api/me/chest/claim`).
- Une seule attribution par bloc : index unique, dans la même transaction que le stock. Jamais cumulé avec un bonus Trésors.
- Refusés par test : bloc à venir, bloc ordinaire, coffre de pièces, profondeur non validée, autre saison, second appareil, rejeu.
- **Limite connue** : comme pour Trésors, la suite des blocs vient de la sauvegarde du joueur. Une sauvegarde trafiquée pourrait donc viser des coffres à bombe, mais reste bornée par le plafond de 10 par saison et la profondeur validée.

### Choix techniques faits seul

- Nouvelles lignes placées juste après la ligne de pièces : une page restée ouverte pendant la mise en ligne garde le même tirage pour tout le reste.
- Chances affichées dans le rayon Coffres plutôt que dans un nouvel écran.
- Table ajoutée : `mine_chest_claims` (ajout seul). Aucune donnée existante modifiée.

### Tests effectués

- **Tests locaux** : profil CRITIQUE, 325/325 fichiers, **2547/2547** verts en 17 min 05 s (arbre `6ddb6dc4c568`, commit `02a00af`). Preuve réutilisée pour develop et la release, contenu identique.
- **GitHub Actions** : verts sur [la branche](https://github.com/ReC82/Dig/actions/runs/52324777457), [develop](https://github.com/ReC82/Dig/actions/runs/52327919640) et [main](https://github.com/ReC82/Dig/actions/runs/52327921550).
- **Version servie** : `1.0.0+2b4f285` sur les deux domaines.
- `test/mine-loot-147.test.js` : 9 tests — tables, tirage identique page/serveur, versement unique, repli, plafond, falsifications, ancienne sauvegarde, routes et second appareil.
- Navigateur, serveur de test (`test/e2e/mine-loot-147.e2e.js`) : 79 contrôles à 320, 390 et 1280 px, et en EN, NL, ES, IT à 320 px. Pas d'essai sur un vrai téléphone. L'ouverture par clé est couverte par le code commun et un test de structure, pas par un parcours navigateur.
- **Échec rencontré et corrigé** : un premier run ([52322707029](https://github.com/ReC82/Dig/actions/runs/52322707029)) était rouge sur un test des expéditions de Niviko (#205), sans rapport avec les coffres. Il échouait aussi sur `develop` l'après-midi, car son horloge simulée franchissait minuit. Le test part maintenant d'une heure fixe ; ses vérifications sont inchangées et il passe à quatre heures de départ.

### Impact sur les données et déploiement

- Copie de la base : version 4 publiée, joueurs, sauvegardes, classements, saisons, ligues, compteurs de clics et stocks identiques avant et après.
- Production : mêmes empreintes que la sauvegarde `dig-20261228-163815-pre-deploy-2b4f285.sqlite` ; contrôle d'intégrité ok ; aucun message d'erreur.
- Drapeaux : aucun changement. SHA précédent : `88b31f9`.

### Procédure de test en jeu (1 min)

1. Recharge la page, puis **Boutique → 📦 Coffres**, tout en bas : « Coffres trouvés en minant ».
2. Touche **Coffre en fer** : tu dois voir 7 lignes, dont « Bombe de roche 1 % » et « Charge à gemmes 0,05 % ». Avec Trésors ×100, la ligne de pièces indique aussi « avec Trésors ×100 : 60 000 – 120 000 ».
3. Rien d'autre à provoquer : la première bombe ou rune trouvée en minant s'affichera dans la fenêtre du coffre et dans le Journal.

### Recette UX

- **Tenus** : U1, U2 (rien de coupé à 320 px en cinq langues), U13 (images existantes des trois coffres), U14 (courte apparition du contenu, coupée si le joueur réduit les animations), U15, U16.
- **Non tenu en partie** : les bombes et runes gardent leurs pictogrammes actuels (💣, 🔮) dans la fenêtre ; leurs illustrations relèvent de #167.
- **Constaté hors ticket** : les noms des bombes ne sont pas traduits en italien.

### Changelog joueur, onglet Bientôt, API IA

- Ajouté : `2026-12-28-bombes-runes-coffres-mine` (nouveauté, `replacesSoon: coffres-mine-objets`).
- Aucun appel IA.

### Décisions demandées et suite

- **Aucune décision nécessaire** pour cette phase. Il ne reste rien à développer dans #147.
- Question ouverte du 20/12, non bloquante : la conversion des pièces en fragments par les coffres de la boutique.
- **Retour arrière** : panel 🎁 Récompenses → republier la version 3. À faire **avant** tout retour arrière du code : l'ancien jeu ne lit pas les nouvelles lignes et reviendrait aux tables d'origine, plus riches en fragments.

### Bilan du nettoyage

**Nettoyage fin de ticket #147** : 1 élément(s) supprimé(s) (3.7 Mo) · libre 21.12 Go → 21.13 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-147-rqRsCW (3.7 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-147 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Copie de la base supprimée, serveurs de test arrêtés, worktree de release retiré.

## 28/12/2026 — « Trésors » livré : multiplicateur hebdomadaire des pièces des coffres trouvés en minant

### État réel

**EN LIGNE — BÊTA RÉELLE (tous)** — déployé en production (SHA `81c6db9`), en attente de recette. Classement : **Après lancement**.

GO du propriétaire du 28/12/2026 (commentaire 8148842219). Il remplace l'option « pièces indexées D′ », qui n'est donc **pas** développée.

| Demande | État |
|---|---|
| Amélioration de la semaine payée en pièces, niveaux progressifs, maximum affiché | ✅ actif |
| Pièces des coffres trouvés en minant multipliées une seule fois, autres récompenses inchangées | ✅ actif |
| Coffres de la boutique jamais multipliés | ✅ vérifié par test |
| Retour à ×1 à la nouvelle saison | ✅ vérifié par test (saison simulée) et en navigateur |
| Barème réglable dans le panel existant | ✅ ⬆ Améliorations → Trésors |
| Phase 1 (bombes et runes des coffres de la boutique) | inchangée |
| Phase 2 (bombes et runes dans les coffres de la mine) | ✅ livrée le même jour, section ci-dessus |

### Grille retenue

| Niveau | Pièces du coffre | Ouvert dès | Prix | Coffres pour rembourser le niveau (environ) |
|---|---|---|---|---|
| 1 | ×2 | 15 m | 200 | 1 |
| 2 | ×5 | 40 m | 1 200 | 1 |
| 3 | ×10 | 80 m | 5 000 | 3 |
| 4 | ×25 | 150 m | 22 000 | 5 |
| 5 | ×50 | 250 m | 65 000 | 8 |
| 6 | ×100 | 400 m | 200 000 | 13 |
| 7 (maximum) | ×200 | 650 m | 600 000 | 19 |

Total des sept niveaux : 893 400 pièces par semaine. La profondeur est celle de la saison en cours, validée par le serveur.

**Gain net sur la saison** (pièces gagnées en plus, prix des niveaux déduit ; 600 parties simulées par case) :

| Saison menée à | Occasionnel | Assidu (Cœur d'or 2) | Maximum (toutes reliques) |
|---|---|---|---|
| 50 m | +3,5 % | +1,9 % | +0,6 % |
| 100 m | +7,1 % | +4,7 % | +4,1 % |
| 200 m | +7,6 % | +6,8 % | +5,0 % |
| 400 m | +6,4 % | +3,2 % | +1,2 % |
| 600 m | +8,6 % | +6,7 % | +4,5 % |
| 1 000 m | +7,5 % | +5,8 % | +3,8 % |

- Repère du GO : environ +5 à +8 %. Le joueur occasionnel y est de 100 à 600 m environ, l'assidu un peu en dessous à 100 et 400 m, le profil maximum en dessous partout.
- **Écart à connaître** : les niveaux 1 et 2 se remboursent en un coffre environ, donc presque tout de suite. Deux barèmes plus chers ont été simulés : le gain net tombait à zéro ou devenait négatif entre 50 et 100 m. J'ai gardé un début accessible et des niveaux hauts lents à rembourser.
- **Limites de la simulation** : boosts, bonus du jour, souvenirs et gains hors ligne ne sont pas comptés. La part réelle des coffres sera donc plus basse.
- Outil : `node tools/balance/chest-treasure-147-sim.js --runs 600` (lecture seule).

### Comment ça marche

- **Achat** (`POST /api/me/treasure/buy`) : le serveur vérifie saison, niveau suivant, prix affiché, profondeur validée et solde, puis débite dans la même transaction.
- **Coffre** (`POST /api/me/treasure/claim`) : la page crédite le tirage de base comme avant et note seulement le numéro du bloc. Le serveur rejoue le tirage à partir de la partie enregistrée et crédite `base × (multiplicateur − 1)`. **Aucun montant envoyé par la page n'est lu.**
- **Une seule fois** : index unique (compte, partie, numéro de bloc), numéros croissants, crédit et journal dans la même transaction.
- **Rien de rétroactif** : un coffre ouvert avant l'achat reste au tirage de base.
- **Coupure réseau** : le coffre reste en attente dans la sauvegarde et le bonus arrive au retour, une fois.
- **Base de données** : deux tables ajoutées (`treasure_buys`, `treasure_bonuses`), aucune donnée existante modifiée. Le barème publié avant ce ticket est complété à la lecture, jamais réécrit.

### Choix techniques faits seul

- Le bonus compte dans le total de pièces gagnées (missions et objectifs « gagner des pièces »), comme les pièces du coffre. Il ne compte **jamais** dans le classement, qui dépend de la profondeur.
- Un joueur sans compte achète et reçoit le bonus sur son appareil, comme pour les autres améliorations. S'il crée un compte, son niveau est conservé dans la limite des profondeurs requises.
- Illustration : coffre en bois déjà dessiné pour la mine. Une image dédiée peut être appliquée depuis 🎨 Icônes (`upgrade_treasure`).

### Tests effectués

- `test/treasure-147.test.js` : 12 tests — tirage serveur identique au vrai jeu sur 3 000 blocs, ×1 puis ×N, double attribution refusée, blocs et montants falsifiés, coffre d'avant l'achat, coffres de la boutique, saison simulée, ancien onglet, partie sans compte, panel, routes et second appareil.
- Navigateur réel (`test/e2e/treasure-147.e2e.js`) : 98 contrôles sur 320, 390 et PC, en FR, EN, NL, ES et IT — palier fermé, trois achats, « 116 × 10 = 1 160 pièces », coupure réseau, rechargement, solde identique écran/serveur, nouvelle semaine.
- **Tests locaux** : profil CRITIQUE, 322/322 fichiers, **2516/2516** verts en 16 min 03 s (arbre `064d3f8eaaf5`, commit `3b67c2f`). Preuve réutilisée pour develop et release, contenu identique.
- **GitHub Actions** : verts sur [la branche](https://github.com/ReC82/Dig/actions/runs/52295357579), [develop](https://github.com/ReC82/Dig/actions/runs/52298023766) et [main](https://github.com/ReC82/Dig/actions/runs/52298489689).
- **Version servie** : `1.0.0+81c6db9` sur les deux domaines.
- Une première suite complète a été arrêtée volontairement après deux minutes pour corriger un cas rare : bonus écrasé si la réponse du serveur se perdait.

### Impact sur les données des joueurs

Aucune donnée existante modifiée. Joueurs, sauvegardes, classements, saisons, ligues et compteurs de clics ont la même empreinte avant et après, sur la copie de la base comme en production. Contrôle d'intégrité : ok. Sauvegarde : `dig-20261228-134949-pre-deploy-81c6db9.sqlite`.

### Procédure de test en jeu

1. Descends à 15 m cette semaine, puis ouvre **Amélios → Trésors** : la carte affiche « Pièces ×1 → ×2 » et le prix, 200 pièces.
2. Touche **Améliorer** : le niveau passe à 1 et 200 pièces sont débitées.
3. Continue de creuser jusqu'à un coffre contenant des pièces : la fenêtre affiche par exemple « 185 × 2 = 370 pièces », et ton solde augmente du total.
4. Ouvre un coffre dans la Boutique : son montant n'est pas multiplié.

### Recette UX

- **Tenus** : U2 (aucun défilement horizontal, rien de coupé à 320 px en cinq langues), U13 (illustration existante du coffre), U15 (aucune étiquette bêta) et U16 (carte compacte, règle derrière « ? »).
- **Partiel** : U1. À 390 px et sur PC la carte est visible d'emblée ; à 320×640 elle est la quatrième et son bas demande un court défilement.
- **Corrigé pendant la recette** : fourchette de pièces illisible retirée ; palier « Dès 150 m » rendu lisible ; textes NL et ES raccourcis.
- **Non ajouté** : aucune animation propre à Trésors (U14). L'ouverture du coffre garde la sienne.

### Changelog joueur et onglet Bientôt

- Ajouté : `2026-12-28-tresors-coffres-mine` (nouveauté, `replacesSoon: coffres-mine`).
- Bientôt : l'annonce `coffres-mine` est remplacée ; nouvelle annonce `coffres-mine-objets` pour les bombes et runes de la phase 2.

### API IA

Aucun appel IA.

### Points restants et retour arrière

- **Reste** : phase 2, bombes et runes dans les coffres de la mine.
- **Question ouverte** (20/12, non bloquante) : conversion des pièces en fragments, option (a) à confirmer.
- **Arrêt d'urgence** : panel ⬆ Améliorations → Trésors → Suspendre (achats, effets ou affichage). Niveaux et pièces déjà gagnées conservés. À faire **avant** tout retour arrière du code.

### Bilan du nettoyage

**Nettoyage fin de ticket #147** : 1 élément(s) supprimé(s) (2.8 Mo) · libre 21.27 Go → 21.28 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-147-QYqG9x (2.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-147 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Copies de la base de production supprimées, serveurs de test arrêtés, worktree de release retiré. Le worktree du ticket est retiré après l'intégration de ce rapport.

## 20/12/2026 — Phase 1 livrée : bombes et runes rares dans les coffres de la boutique, coffre simple < 80 %

### État réel

**Déployé en production (SHA `71e66e3`) — en attente de recette.** Classement : **Après lancement**.

Le GO du 19/12 couvre plusieurs étapes. Cette session livre celles qui ne dépendent d'aucun autre ticket :

| Décision du 19/12 | État |
|---|---|
| Coffre simple sous 80 % | ✅ **actif** : ligne principale 500–600 → **300–400** pièces (92 % → **75,9 %** du prix en pièces, **79 %** consommables compris) |
| Boutique : prix fixes + canal des consommables | ✅ **actif** : prix inchangés (800 / 15 000 / 80 000) |
| Tables § 7.1 actualisées après ×10 #146, boutique d'abord | ✅ **actif** (tableau ci-dessous) |
| Rune = matériau découvert au hasard | ✅ **actif** (sinon palier en dessous, sinon pièces) |
| Plafond 10 consommables/saison | ✅ **actif** (par compte, toutes sources de coffres) |
| Vérifier le risque pièces → fragments | ✅ vérifié, **rien modifié** (barème non autorisé) : voir plus bas, question 1 |
| Coffres de la mine : pièces indexées D′ (1–2/2–4/4–8 blocs × Sac × Cœur une fois, plancher actuel) | ⏳ **pas commencé** : le GO dit « avec ou après la phase 1 de #129, jamais avant ». Or la phase 1 de #129 (plafond des recharges, coûts des niveaux hauts) n'a **pas encore de GO**. |
| Coffres de la mine : bombes/runes avec réclamation serveur (phase 2) | ⏳ prochaine session de ce ticket (autorisée, rien ne bloque) |
| Indexation des prix de la boutique | plus tard (décision du 19/12) |

### Tables publiées (version 3, décision `issue147-shop-chest-loot-2026-12-20`)

Le poids des consommables est **pris sur la ligne « pièces » principale**. Fragments, boosts, objets de collection et
gros lots gardent **exactement** leur probabilité (test automatique). Valeur des consommables = prix boutique actuel
(×10 de #146 et #144), soit une borne haute.

| Coffre (prix) | Lignes ajoutées | P(consommable) | Pièces moy. v2 → v3 | Valeur consommables | Total / prix |
|---|---|---|---|---|---|
| Simple (800) | 🧨 pétard 0,5 % | 0,5 % | 736 → **607** | 25 | **79 %** (avant 92 %) |
| Rare (15 000) | 💣 bombe de roche 1 % · 💥 charge à minerai 0,3 % · 🔮 rune commune 0,3 % | 1,6 % | 4 706 → 4 594 | 954 | 37 % |
| Antique (80 000, 5/saison) | 💥 charge à minerai 1 % · 🔮 rune peu commune 0,5 % · 🎇 charge à gemmes 0,2 % · 🔮 rune rare 0,1 % | 1,8 % | 11 458 → 10 873 | 6 963 | 22 % |

Actualisation après ×10 : le coffre simple ne garde que le pétard à 0,5 %. En effet, une bombe de roche (25 000) dans un
coffre à 800 aurait fait un gros lot à 31 fois son prix, et le coffre aurait dépassé 80 % de rendement. Les coffres rare et
antique gardent les probabilités du § 7.1. Jamais de rune épique ni légendaire.

### Changements réalisés

- `server/chestLoot.js` (nouveau) : versement d'une bombe ou d'une rune **dans la transaction de l'ouverture**.
  - Écrit le stock réel (`bomb_stock` / `rune_stock`), le journal du stock (`kind` « admin » = hors achat, `ref chest147:…`) et un journal dédié `chest_loot_grants` (ajout seul, triggers).
  - Plafond de 10 par saison.
  - Repli sur la ligne « pièces » principale si : fonction fermée ou en avant-première, objet suspendu dans le panel, aucun matériau découvert, plafond atteint, joueur anonyme.
- `server/chestShop.js` : lignes `bomb` / `rune`, repli `fallbackCoinsRow` (jamais le gros lot), noms et icônes dans `/api/shop/chests`.
- `server/rewardTables.js` : types `bomb { item, qty }` / `rune { tier, qty }` (boutique seulement, paliers commun → rare, quantité 1–3).
  - L'équilibre affiché tient compte des consommables, et une table qui rend son prix en valeur totale est refusée.
  - Décision unique : la v3 n'est publiée que si les coffres de la boutique sont **toujours la v2 du 10/11**, sinon rien n'est écrasé.
- Panel 🎁 Récompenses : choix de la bombe ou du palier de rune, quantité, note « au plus 10 par saison / repli ».
- Jeu : fenêtre « Récompenses et chances » (lignes 💣/🔮 + règle repliée « Bombes et runes rares »), popup « 🧨 Pétard de terrassier × 1 — dans ton stock ».
  - Les stocks de bombes et de runes sont relus après l'ouverture.
  - Textes en FR/EN/NL/ES, et IT à la main, sans IA.
- `server/bombs.js`, `server/runes.js` : `grantFromChest` (stock réel + journal). `server/news.js` : annonce Bientôt « Des coffres de mine plus généreux » (`coffres-mine`).
- Tests : `test/chest-loot-147.test.js` (7 tests) et `test/e2e/chest-loot-147.e2e.js` (Chromium 320 / 390 / PC).

### Risque de conversion pièces → fragments (vérifié, rien modifié)

Les coffres de la boutique s'achètent en pièces et peuvent donner des fragments. L'Aimant à éclats ajoute +1 à +5
fragments par tirage. Les fragments achètent les reliques (**1 617 fragments** pour tout mettre au maximum, dont le Cœur d'or
×2 pièces). La limite technique est de 30 ouvertures par minute et par compte.

| Coffre | Coût net¹ | Pièces par fragment, sans Aimant | avec Aimant 5 | Avant (v2) |
|---|---|---|---|---|
| Simple | 193 | ≈ 13 700 | **≈ 2 300** | 4 500 / 760 |
| Rare | 10 406 | ≈ 70 800 | ≈ 11 800 | 70 800 / 11 800 |
| Antique (5/saison) | ≈ 69 000 | ≈ 108 000 | ≈ 22 000 | volume négligeable |

¹ prix − pièces rendues en moyenne (boost et consommables non déduits).

- **Le risque existe toujours.** Toutes les reliques au maximum coûtent ≈ **6 M de pièces** en coffres simples (≈ 32 000 ouvertures, ≈ 18 h au rythme maximal), ou ≈ **30 M** en coffres rares.
- Le joueur le plus avancé de la bêta a ≈ 14 M de pièces (recette du 19/12).
- La v3 le rend **3 fois plus cher** qu'avant pour le coffre simple, mais ne le supprime pas.
- Ce risque existait déjà en v2. L'admin signale d'ailleurs ces tables comme « non conformes à la décision du 04/11 (#49) : fragments contre pièces ».
- Rien n'a été modifié, car le barème des fragments n'est pas autorisé par le GO : **question 1**.

### Procédure de test

```bash
cd <worktree> && npm ci
node --test test/chest-loot-147.test.js                 # 7 tests
NODE_ENV=development DB_FILE=<copie> PORT=3147 ADMIN_SECRET=… node server/index.js
DIG_E2E_BASE=http://127.0.0.1:3147 DIG_E2E_ADMIN=… DIG_E2E_DB=<copie> NODE_PATH=<playwright-core> node test/e2e/chest-loot-147.e2e.js
```

### Vérifications effectuées

- Tests locaux : `npm test` **1770/1770** (branche). Sur le SHA exact `71e66e3`, sans fichier de clé IA (`HOME=$(mktemp -d) npm test`) : **1770/1770**.
- GitHub Actions : `develop` `71e66e3` → **success** ([run 50579674406](https://github.com/ReC82/Dig/actions/runs/50579674406)) ; `main` : voir le commentaire du ticket.
- Copie de la base de production démarrée en `NODE_ENV=production` :
  - décision appliquée, v3 publiée ;
  - empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ;
  - copie supprimée.
- Parcours Chromium sur une copie de la base (serveur de test arrêté ensuite) : **16/16 OK**.
  - 320 / 390 / 1280 : les lignes bombe et rune sont visibles, la règle est repliée, aucun débordement, aucune erreur console.
  - PC : ouverture réelle d'un coffre (table de test à 100 % pétard) → popup « 🧨 Pétard de terrassier × 1 — dans ton stock », stock serveur 1, journal 1. Puis retour arrière.
- **Impact sur les données des joueurs** : aucune écriture dans les sauvegardes, les comptes ou les classements. Ajouts seulement : la table `chest_loot_grants`, la version 3 des tables et une décision.

### Déploiement

- SHA déployé : **`71e66e3`** (20/12 05:30, Bruxelles), précédent `eb7394e`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261220-052959-pre-deploy-71e66e3.sqlite`.
- Après le déploiement :
  - dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+71e66e3` ;
  - `quick_check` ok ;
  - journal sans erreur (« version 3 publiée », « annonce Bientôt n° 108 ») ;
  - empreintes joueurs identiques à la sauvegarde ;
  - `/api/shop/chests` sert la v3.
- **Retour arrière**, au choix :
  - tables seules : panel 🎁 Récompenses → Versions → republier la **v2** (l'interface est conservée) ;
  - code : `git -C /home/ubuntu/Dig reset --keep eb7394e` puis redémarrage. La v3 resterait alors en base, illisible pour l'ancien code : republier d'abord la v2 dans le panel.

### Test fonctionnel à faire par le propriétaire

1. **Améliorations** → descendre aux coffres → **ℹ️ Récompenses et chances** du **coffre rare**. Attendu :
   - 8 lignes, dont « 💣 Bombe de roche × 1 (rare) 1 % », « 💥 Charge à minerai × 1 (rare) 0,3 % » et « 🔮 Rune commune × 1 (rare) 0,3 % » ;
   - fragments, boost, objet et gros lot inchangés.
2. Même fenêtre pour le **coffre simple** : « 💰 300 – 400 pièces » et « 🧨 Pétard de terrassier × 1 (rare) 0,5 % ».
3. Ouvrir quelques coffres simples. En cas de bombe ou de rune (rare : 0,5 à 1,8 %), le popup dit « … dans ton stock » et l'objet apparaît dans 🛒 Boutique → 💣 Bombes / 🔮 Runes.
4. Panel → 🎁 Récompenses : la v3 est en vigueur. L'éditeur d'un coffre de la boutique propose « 💣 Bombe (rare) » et « 🔮 Rune (rare) ». L'équilibre affiche « … % avec les consommables ».
5. Cloche → 🔜 Bientôt : « Des coffres de mine plus généreux ». La nouveauté « Bombes et runes rares dans les coffres de la boutique » arrive 10 minutes après la mise en service.

### Changelog joueur et Bientôt

- Changelog : `server/content/changelog/2026-12-20-coffres-boutique-bombes-runes.json` (feature, minor, inscrits, lien Améliorations). Pas de `replacesSoon` : aucune annonce Bientôt n'existait pour cette partie.
- Bientôt : `coffres-mine` (phase 2 + D′) ajoutée. Elle sera remplacée (`replacesSoon`) quand les coffres de la mine seront livrés.
- Drapeaux : aucun drapeau changé (bombes, runes et inventaire déjà publics) ; audit `beta-flags-audit` non nécessaire.

### Choix techniques faits seul

- **Réel seulement** : aucun stock de TEST crédité par un coffre (les remises à zéro du bac à sable n'auraient pas nettoyé le journal). Avant-première = repli sur les pièces.
- **Journal du stock `kind = 'admin'`** : la contrainte CHECK des journaux #144/#146 n'accepte que buy/use|activate/admin. La modifier aurait exigé de recréer la table, une migration destructive interdite. La source exacte est dans `ref` (`chest147:…`) et dans `chest_loot_grants`.
- **Plafond de 10** compté sur la saison active, pour toutes les sources (la boutique aujourd'hui, la mine en phase 2).
- **Coffre simple** : l'exemple 400–500 du rapport du 18/12 donnait encore 84 % (le gros lot pèse 48 % du prix), d'où 300–400.

### Décisions demandées au propriétaire

1. **Conversion pièces → fragments**, risque confirmé ci-dessus :
   - (a) retirer les fragments des coffres achetés en pièces (préréglage « boutique sans fragments » du panel, conforme à #49) ;
   - (b) plafonner les coffres simples/rares par jour (ex. 20/jour) ;
   - (c) rien.

   Recommandation : **(a)**.
2. **Phase 1 de #129** (plafond des recharges, coûts des niveaux hauts) : c'est le préalable que tu as fixé pour les pièces indexées D′ des coffres de la mine. La lancer maintenant, ou laisser D′ en attente ? Recommandation : **trancher #129 d'abord**. Rien n'est codé pour D′.

### Restant à réaliser

- **Phase 2** (autorisée, prochaine session de ce ticket) : bombes et runes dans les coffres de la mine, avec réclamation serveur. Le serveur rejoue le tirage depuis la graine et le numéro de bloc ; une seule réclamation par bloc ; même plafond.
- **D′** (autorisé, mais après la phase 1 de #129) : pièces indexées des coffres de la mine, calcul partagé navigateur/serveur, contrôle à la sauvegarde, fiche « Détail du bloc » #133.
- Indexation des prix de la boutique : plus tard (décision du 19/12).

---

# 18/12/2026 — Étude d'origine (rien n'était modifié en jeu)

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
