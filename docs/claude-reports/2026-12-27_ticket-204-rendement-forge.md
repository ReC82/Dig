# Ticket #204 — [P2][Économie Forge] Rendement minier réel : pierre, grès, granite

https://github.com/ReC82/Dig/issues/204 · Session DIGORCH du 30/12/2026 (essai et barème : 27/12, plus bas)

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `2bbe6ab`. Après lancement. Aucun blocage.

Déjà livré : l'essai gratuit du Rendement, validé (« 204 ok ») → Cette session : le **vrai** Rendement, avec tes réponses A/A/A.

### Test à faire en jeu
1. **Rapide (1 min, rien de réel)** : Paramètres → Bêta → **Essais rapides** → « Forge : rendement ». Casse un bloc, passe au niveau 1 (5 s), puis « Casser 10 blocs » : **+11**.
2. **Réel** : Village → Forge → Pierre → **Rendement**. Au niveau 0, tu vois « 1 → 1,1 par bloc », 25 000 pièces, 5 charbons et 1 h. Rien n'est payé avant ta confirmation.

L'heure réelle de travaux ne bloque rien : l'échéance est prouvée par les tests automatiques.

![Forge, choix du Rendement](img/ticket-204-reel.webp)

## Ce qui a changé
| Niveau | Par bloc à la main | Pièces | Matériaux | Durée |
|---|---|---|---|---|
| 1 | 1,1 | 25 000 | 5 charbons | 1 h |
| 2 | 1,2 | 75 000 | 1 lingot de fer | 3 h |
| 3 | 1,3 | 200 000 | 1 lingot + 1 pierre d'affinité du matériau | 8 h |
| 4 | 1,4 | 500 000 | 2 lingots + 1 pierre d'affinité | 16 h |
| 5 | 1,5 | 1 200 000 | 3 lingots + 2 pierres d'affinité | 24 h |

Granite demande une Forge niveau 2, comme pour la Puissance.

- La Forge propose deux choix par matériau : **Puissance** (dégâts) et **Rendement** (récolte). Ils sont indépendants : autres coûts, autre chantier, aucun n'attend l'autre. Un seul chantier de Rendement à la fois.
- Les dixièmes s'accumulent dans l'inventaire (par exemple 43,3). Seules les unités entières se vendent ou se dépensent.
- Le gain s'**ajoute** à celui d'un monument, sans se multiplier : 1 + 0,1 (Forge) + monument.
- La fiche du bloc affiche « Récolte à la main : 1,1 par bloc » quand un bonus est actif.

| Compte pour le bonus | Quantité de base seulement |
|---|---|
| Bloc cassé à la main | Auto-Dig seul |
| Bloc touché au moins une fois à la main, fini par l'Auto-Dig | Bombes, runes, duels |
| Rage naturelle | Potions de Rage, expéditions, récompenses, autres sources |

Classement, œufs, stocks et niveaux de Puissance n'ont pas changé. Rien n'est repris de l'essai. Aucun autre matériau n'est ouvert.

## Choix faits seul
- **Potions de Rage** : exclues du bonus de la Forge seulement. Un bonus de monument continue de s'y appliquer, comme avant.
- **Départ** : le bonus compte à partir de la fin des travaux, jamais sur les blocs déjà cassés.
- **Réglage** : coûts et durées modifiables dans le panel (Village → Rendement). Un chantier lancé garde son échéance. Le gain par niveau reste fixe.
- **Essai gratuit** : il lit maintenant le vrai barème, pour rester fidèle s'il est ajusté.
- Pas d'annonce « Bientôt » : le Rendement est ouvert directement.

## Validation
- **Tests locaux** : profil CRITIQUE, 369/369 fichiers, **2936/2936** verts, 19 min 31 s, sur le contenu exact mis en ligne (arbre `a47b2096862e`). Une première passe avait trouvé 2 échecs venant du ticket (texte italien manquant, ordre d'une réponse), corrigés avant la livraison.
- **GitHub Actions** : success sur develop `2bbe6ab` (https://github.com/ReC82/Dig/actions/runs/52745060188). Pour main : même SHA.
- **Version servie** : `1.0.0+2bbe6ab` sur les deux adresses.
- **Vérifié automatiquement** (`test/harvest-yield-204.test.js`, 13 tests) : 10 blocs au niveau 1 = 11 ; cumul avec un monument ; double envoi payé une fois ; refus 1 ms avant l'échéance, niveau acquis à l'heure et hors ligne ; dixièmes conservés, y compris au changement de saison ; Auto-Dig seul et fausses déclarations sans bonus ; potions exclues ; arrêt du panel.
- **Parcours navigateur** : vrais coups de pioche, 9 pierres cassées à la main font passer le stock de 40 à 49,9. Double clic payé une fois. Parcours de la Forge et de l'essai rejoués.

## Données et retour arrière
- Deux tables ajoutées, vides : `village_yields` et `village_yield_settings`. Aucune donnée joueur modifiée.
- Copie de la base puis production comparées à la sauvegarde : comptes, sauvegardes de jeu, stocks et classements identiques. Copie supprimée.
- Drapeau `harvest_yield` : absent → **public** (ton GO du 28/12) ; `forge_yield` reste en essai gratuit. Audit des drapeaux : aucune restriction nouvelle.
- **Pour couper** : panel → Avant-premières → `harvest_yield` → OFF. Niveaux, stocks et dixièmes sont gardés.
- **Retour du code** : `6a7f7af`, après avoir coupé le drapeau. Sauvegarde : `dig-20261230-131922-pre-deploy-2bbe6ab.sqlite`.

## Recette UX (captures 320 / 390 / PC relues)
- **Tenus** : coût, durée et bouton visibles sans défiler (390 et 320), règles derrière ⓘ, boutons d'au moins 44 px, clavier, Retour ferme la fenêtre sans rien débiter, aucun défilement horizontal, rien de coupé en quatre langues.
- **U13** : illustrations existantes du jeu, aucun placeholder ajouté. Les emojis de quelques matériaux rares dans la grille existaient déjà. **U14** : barre de travaux et message de réussite dans la fiche.

## API IA
Aucun appel IA.

## Changelog joueur
`2026-12-30-rendement-forge` (nouveauté), publié après 10 min de service stable.

## Limites
- Non vérifié sur un vrai téléphone.
- Aucun joueur n'a encore acheté un niveau : le premier usage réel reste à observer.

## Nettoyage (#138)
**Nettoyage fin de ticket #204** : 6 élément(s) supprimé(s) (24.3 Mo) · libre 19.10 Go → 19.13 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-204-fSQplW (11.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-204.sqlite (9.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-trial-hub-269-3849685.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-trial-hub-269-3862168.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-trial-hub-269-3869592.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-trial-hub-269-3873027.sqlite (912 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-204 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimé avant ce bilan : worktrees de release `release-6e7ffef` et `release-2bbe6ab`, copie de la base
- signalé, hors ticket : le test des essais rapides (#269) laisse à chaque passage une petite base `test-trial-hub-269-*.sqlite` dans `server/data`

---

# Session du 27/12/2026 : essai gratuit et barème (historique)

# Ticket #204 — [P2][Économie Forge] Rendement par matériau : essai public gratuit et barème proposé

https://github.com/ReC82/Dig/issues/204 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — TEST GRATUIT (tous)**, SHA servi `a3dd61a`. En attente de ta recette et de tes décisions ci-dessous. Classement : après lancement.

Déjà livré : la Puissance de la Forge (+1 à +5 dégâts par matériau) → Cette session : un essai du Rendement (+0,1 à +0,5 matériau par bloc) sur pierre, grès et granite, et un barème chiffré. **La récolte, les stocks et la Forge réels n'ont pas changé.**

### Test à faire en jeu (3 min)
1. Village → **Forge** → Pierre → en bas de la fiche, « **Essayer le Rendement** ». (Sans Forge : marteau → Artisanat, tout en bas. Sans village : écran d'achat du terrain.)
2. Tape le bloc jusqu'à ce qu'il casse : le stock passe à 1. Les coups intermédiaires ne donnent rien.
3. « **Améliorer au niveau 1** », attends 5 s, puis « **Casser 10 blocs** » : +11.
4. « **Finir à l'Auto-Dig** » sur un bloc intact : +1. Tape d'abord une fois le bloc, puis le même bouton : +1,1.
5. Ferme : ton vrai stock de pierre n'a pas bougé.

![Forge et essai à 390](img/ticket-204-rendement-390.webp)
![Catalogue, 320, néerlandais, PC](img/ticket-204-rendement-320-pc.webp)

## Ce que fait l'essai
- **Deux spécialités séparées.** Rendement : améliorable ici. Puissance : lue dans la vraie Forge ; elle casse les blocs d'essai plus vite, sans changer la quantité.
- **Un gain par bloc détruit**, jamais par coup. Le serveur numérote les blocs : un renvoi ou un second appareil ne récolte pas deux fois.
- **Coûts entiers.** Avec 12,1 pierres, tailler une pierre d'affinité en prend 5 et laisse 7,1. Avec 0,9, impossible de payer 1.
- **Temps accéléré 720 fois** (24 h = 2 min) ; les deux durées sont affichées.
- **Ouverture réelle verrouillée** : le panel refuse le mode public.

## Barème proposé (rien n'est appliqué)

| Niveau | Par bloc | Pièces | Matériaux (exemple : pierre) | Durée |
|---|---|---|---|---|
| 1 | 1,1 | 25 000 | 5 charbons | 1 h |
| 2 | 1,2 | 75 000 | 1 lingot de fer | 3 h |
| 3 | 1,3 | 200 000 | 1 lingot + 1 pierre d'affinité | 8 h |
| 4 | 1,4 | 500 000 | 2 lingots + 1 pierre d'affinité | 16 h |
| 5 | 1,5 | 1 200 000 | 3 lingots + 2 pierres d'affinité | 24 h |

- **Pas d'impasse** : le matériau visé n'est jamais demandé aux niveaux 1 et 2.
- **Coût brut total** des 5 niveaux, pour la pierre : 20 pierres, 21 fers, 20 charbons, 2 000 000 de pièces. Pour comparer, l'ancien barème de la Puissance demandait 150 pierres dès le premier niveau.
- **Déblocage** : comme la Puissance. Granite demande une Forge niveau 2. Aucun niveau de Puissance exigé.
- **Coût non cumulé avec la Puissance** : chacune se paie à part.

### Effet attendu
Probabilités exactes du catalogue ; `node tools/balance/yield-204-sim.js --db <base>`.

| À 250 m, niveau 5 | 15 blocs/jour | 40 blocs/jour | 110 blocs/jour |
|---|---|---|---|
| Pierre gagnée en 30 jours | +59 | +158 | +435 |
| Grès | +40 | +106 | +290 |
| Granite | +28 | +74 | +203 |
| Jours pour récupérer les 20 pierres dépensées | 11 | 4 | 2 |

- Au niveau 1, le gain est cinq fois plus faible : +12 à +87 pierres en 30 jours. La profondeur change peu la pierre (de 27 à 34 blocs par jour pour 110 blocs, entre 10 et 800 m) ; à 10 m il n'y a ni grès ni granite.
- Repères de dépense : une extension du village prend 20 à 40 pierres, un Père Noël de pierre 140.
- **Raretés** : la simulation s'arrête aux trois matériaux de l'essai. Pour l'or, les gemmes ou les légendaires, +0,5 par bloc toucherait la revente et les recettes rares : je déconseille de les ouvrir sans étude séparée.

### Situation réelle (16 au 27/12, lecture seule)
- **Pierre** : 362 minées, 505 rapportées par l'Auto-Dig hors ligne, 100 par les runes ; **808 dépensées au village**. Il en reste 118 chez 4 joueurs. Le manque que tu décris est donc réel.
- Même avec tout le monde au niveau 5, le bonus aurait donné **au plus 181 pierres** sur cette période : il soulage sans supprimer la rareté.
- **Pièces** : sur 5 comptes, 3 pourraient payer le niveau 1, 2 le niveau 2 et 1 seul les suivants. L'échantillon est trop petit pour juger les prix à l'usage.

## Comment les dixièmes seraient comptés pour de vrai
Base commune prête et testée, `server/yield.js`, pour la Forge **et** les monuments (#210) : 1 unité = 100 centièmes entiers, bonus additionnés avant un seul crédit. 100 blocs à +0,01 donnent exactement +1.

| | A. Reliquat à côté du stock (retenu) | B. Convertir tous les stocks en centièmes |
|---|---|---|
| Stocks actuels | Inchangés | Tous réécrits (×100) |
| Boutique, vente, recettes, dons | Continuent de lire des unités entières | Tous à modifier en même temps |
| Journal en ajout seul | Inchangé | Ancien et nouveau dans deux unités |
| Retour arrière | Sûr : les stocks restent justes | Dangereux : l'ancien code lirait 100 fois trop |

**À faire à la bascule**, après ton accord :
- Une table ajoutée pour les reliquats, écrite dans la même transaction que la récolte. Elle ne dépend pas de la saison.
- Un compteur de blocs manuels **par matériau** : aujourd'hui, le serveur valide les blocs par matériau et les blocs manuels au total, pas le croisement des deux. Il serait plafonné par ces deux valeurs.
- L'affichage du stock exact dans l'inventaire et l'écran de minage. Vente, achats, constructions et dons gardent leurs montants entiers.

**Attribution proposée** : cassé à la main, bloc mixte touché à la main (même règle que le classement) et Rage naturelle → bonus. Auto-Dig seul, en ligne ou hors ligne, bombes, runes, duels, achats, fabrication, expéditions, coffres, récompenses et potions de Rage → base seulement. Œufs et classement inchangés. La Rage n'est pas simulée dans l'essai.

## Décisions demandées
1. **Activer le Rendement réel avec ce barème ?** A. Oui (recommandé si l'essai te plaît). B. Oui, avec d'autres coûts ou durées. C. Pas maintenant.
2. **Quels matériaux au départ ?** A. Pierre, grès, granite (recommandé). B. Ajouter charbon et fer. C. Tous.
3. **La Rage naturelle donne-t-elle le bonus ?** A. Oui, comme au classement (recommandé). B. Non.

## Choix faits seul
- Une mini-mine plutôt qu'un bonus fictif dans le vrai minage : aucune confusion possible avec le vrai stock.
- « Casser 10 blocs » pour vérifier les dixièmes sans 60 coups.
- Images existantes du jeu pour les matériaux, le lingot et les pierres d'affinité. Compteur de requêtes propre à l'essai, pour ne pas bloquer le vrai village.
- Pas de point rouge « nouveau » (réservé aux vraies zones) ni d'annonce « Bientôt » : la bascule n'est pas décidée.

## Validation
- **Tests locaux** : profil CRITIQUE, 310/310 fichiers, 2 372 tests verts, 15 min 09 s (arbre `7a38c9e79d9d`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur la branche (suite complète, https://github.com/ReC82/Dig/actions/runs/52162036300) et sur `a3dd61a` (develop, preuve réutilisée, https://github.com/ReC82/Dig/actions/runs/52163841613). Sur develop, le job annexe « DIGORCH #101 » a d'abord été annulé : le téléchargement du dépôt par GitHub est resté bloqué 5 min, avant tout test. Ce seul job a été relancé une fois, avec succès.
- **Version servie** : `1.0.0+a3dd61a` sur les deux adresses.
- Nouveaux tests : `test/forge-yield-204.test.js` (10) — base **entière** identique avant et après un parcours jusqu'au niveau 5 pour lody, un compte standard et un joueur sans village ; dix récoltes, reprise après neuf, niveaux 0, 1 et 5, renvois, mixte, sources exclues.
- Parcours navigateur `test/e2e/forge-yield-204.e2e.js` entièrement vert : 390, 320, PC au clavier, quatre langues.
- Non testés : téléphone réel ; changement de saison avec un reliquat réel, puisque rien n'est branché (l'essai, lui, ne dépend pas des saisons).

## Données et retour arrière
- Aucune table ni colonne ajoutée, aucune donnée joueur modifiée. L'essai tient dans une ligne de bac à sable par compte.
- Copie de la base de production, puis production réelle comparée à la sauvegarde : tables des joueurs identiques ; seuls ajouts, le drapeau, ses journaux, l'annonce et l'audit habituel de démarrage des trophées. Copie supprimée.
- Sauvegarde vérifiée : `dig-20261227-210848-pre-deploy-a3dd61a.sqlite`. Retour du code : `c4a2903`. Pour fermer seulement l'essai : panel → Avant-premières → `forge_yield` → OFF.
- Drapeaux : `forge_yield` absent → **test** ; aucun autre changé. Audit : 0 restriction, 0 à examiner.

## Recette UX (captures 320 / 390 / PC relues)
- **Tenus** : bloc et amélioration visibles sans défiler, règles derrière ⓘ, phrase d'essai une seule fois, boutons de 44 px, clavier, Échap et Retour du téléphone, aucun défilement horizontal dans l'essai, rien de coupé en quatre langues.
- **U13** : illustrations existantes ; la pièce garde son symbole habituel. **U14** : coup, bloc cassé, stock et niveau acquis animés, neutralisés si le téléphone réduit les animations.
- Limite : sur la vraie fiche de la Forge, le bouton d'essai est sous le bouton « Forger », donc souvent sous le premier écran.

## API IA
Aucun appel IA.

## Changelog joueur
`2026-12-27-essai-rendement-forge` (nouveauté mineure), publié après 10 min de service stable.

## Reste à faire
La bascule réelle, seulement après tes réponses. #210 peut déjà s'appuyer sur `server/yield.js`.

## Nettoyage (#138)
**Nettoyage fin de ticket #204** : 2 élément(s) supprimé(s) (11.1 Mo) · libre 21.88 Go → 21.89 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-204-blv9wa (4.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-204/server/data/test-204.sqlite (6.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-204 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimé avant ce bilan : worktree de release release-a3dd61a
