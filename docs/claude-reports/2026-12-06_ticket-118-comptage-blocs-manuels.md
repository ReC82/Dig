# Ticket #118 — [P0][Classement] S52 — réconcilier profondeur et blocs manuels validés avant clôture

Lien : https://github.com/ReC82/Dig/issues/118 · Branche : `fix/118-comptage-blocs-manuels`

## Session du 26/12/2026 (après-midi) — ton GO 1b / 2a / 3a appliqué

### 1. État réel

**Déployé en production (SHA `691a012`, 26/12 à 12:42, heure de Bruxelles) — en attente de recette.** Bloquant MVP public.

- **1b, nouvelle règle active** : un bloc qui a reçu au moins un coup manuel valide compte **une fois**, même si la dernière tape
  était trop rapide. Un bloc qui n'a reçu que des coups non valides ne compte toujours pas.
- **2a, seuil de 8 tapes/s conservé**, comme la cadence maximale (12/s) et tous les réglages anti-bot.
- **3a, rien de rétroactif** : aucun score, bloc passé ou récompense modifié. La règle vaut pour les blocs cassés avec la version à jour.
- **Nouveau dans Saison** : « Blocs non comptés », visible seulement pour son propre compte.

### 2. Ce qui change

| Cas | Avant | Maintenant |
|---|---|---|
| Coup valide, puis dernière tape trop rapide | non compté | **+1 bloc, une seule fois** |
| Uniquement des tapes trop rapides | non compté | non compté |
| Coup valide, puis Auto-Dig | +1 | +1 |
| Auto-Dig seul, bombe, clé | 0 | 0 |
| Rage naturelle ou potion | selon #166 | inchangé |

- **La preuve est attachée au bloc** (`handHit`) : elle est posée par un coup valide, suit la sauvegarde (F5, autre appareil) et
  repart à zéro au bloc suivant. Une simple frappe ne crédite rien ; seul un bloc détruit compte.
- **Contrôles du serveur inchangés** : réduction selon la cadence, jamais plus de blocs que de clics, rejeu, changement de saison,
  vérifications anti-bot, session unique. Un autoclicker à 12/s qui déclarerait tous ses blocs reste ramené à 8/12.
- **Volontairement non étendu** : les œufs fossilisés et les blocs festifs exigent toujours une dernière tape valide. Ton GO porte
  sur le classement.
- **Effet lié** : ces blocs entrent aussi dans les compteurs qui lisent la même valeur que le classement (missions, badges, profil),
  comme les blocs mixtes depuis #122.

**Écran Saison.** Une ligne fermée sous le classement, absente s'il n'y a rien à montrer. Au toucher : la règle en une phrase,
« Tapes trop rapides », « Non validés par le serveur », et le rappel que l'Auto-Dig et les bombes ne sont pas une pénalité. Les blocs
comptés avant la nouvelle règle sont indiqués à part, car certains avaient peut-être reçu un coup valide. Une décision encore en
attente au serveur n'est pas affichée. Aucun seuil ni donnée d'un autre joueur n'est montré.

**Fiche admin** (Anti-bot → joueur) : « dont N finis par une tape trop rapide après un coup valide » mesure l'effet réel de 1b.

Fichiers : `public/js/blocks.js`, `main.js`, `gameState.js`, `save.js`, `i18n.js`, `public/css/style.css`, `server/seasons.js`,
`server/antibot.js`, `server/db.js` (une colonne de mesure ajoutée), `server/guestTransfer.js`, `server/testRuns.js`,
`public/admin/admin.js`, italien (`i18n/it.json`).

### 3. Effet observé sur les joueurs

**Pas encore mesurable** : personne n'a joué entre la mise en service et ce rapport. Point de départ, relevé juste après :

| Joueur | Déclarés / validés | Finis par une tape trop rapide (avant la règle) | Classés grâce à 1b |
|---|---|---|---|
| lody | 388 / 375 | 276 | — |
| adrien | 79 / 77 | 61 | — |
| bfincoeur | 60 / 60 | 0 | — |
| hugo | 11 / 11 | 0 | — |

Ce qu'on peut attendre : bfincoeur et hugo n'ont perdu aucun bloc à cause de la cadence, donc rien ne devrait changer pour eux. Adrien et lody
perdaient environ 4 blocs cassés à la main sur 10 ; une bonne part devrait désormais compter. Je ne donne pas de chiffre : le jeu n'enregistrait
pas, pour les blocs passés, s'ils avaient reçu un coup valide. La mesure est visible dans la fiche admin dès qu'ils rejouent avec
la page rechargée.

### 4. Vérifications

- **Nouveaux tests** `test/fast-finish-118.test.js` (12) : règle, cas négatifs, `last_hit` inchangé, F5, autoclicker à 12/s, rejeu,
  blocs sans clic, changement de saison, indication dans 4 langues et cas où elle ne doit pas apparaître.
- **Vrai jeu dans Chromium**, base jetable : rafale à 9,7 tapes/s → bloc compté une fois (0 en `last_hit`) ; uniquement des tapes trop
  rapides → 0 ; F5 → conservé ; 6 blocs déclarés = 6 validés = 6 au classement.
- **Tests locaux** : profil CRITIQUE, 281 fichiers sur 281, **2152/2152** en 14 min 30 s (arbre `a59b8bacbede`) ; preuve réutilisée pour
  `develop` et la release, au contenu identique. Un premier passage avait 2 échecs (2150/2152) : deux tests figeaient l'ancien texte
  du code et l'ancienne forme de la fiche admin ; ils ont été mis à jour.
- **GitHub Actions** : branche success (https://github.com/ReC82/Dig/actions/runs/51940135894 ; le premier run 51938031018 était rouge,
  suite complète en échec, avant la mise à jour des deux tests), `develop` success (https://github.com/ReC82/Dig/actions/runs/51942254089),
  `main` success (https://github.com/ReC82/Dig/actions/runs/51942753643).
- **Version servie** : `1.0.0+691a012` sur dig.lodygames.com et dig.lodylands.com.
- **Non vérifié** : vrai téléphone, vrai joueur rapide avec la nouvelle règle, clôture réelle de S52 (28/12 à 00:59).

**Recette UX** : captures 320, 390 et 1280 px relues ; détail fermé par défaut (U3), zone tactile ≥ 44 px (U5), aucun débordement (U2),
composants existants de Saison (U6). U13 et U14 sans objet : aucun nouvel élément de jeu. **API IA** : aucun appel. **E-mails** : aucun.
**Changelog joueur** : `2026-12-26-tape-rapide-coup-valide`. **Bientôt** : aucune annonce n'existait. **Drapeaux** : aucun changé.

### 5. Déploiement

- **SHA sur `develop` et déployé : `691a012`** (branche `fix/118-coup-valide-tape-rapide`).
- Copie de la base de production démarrée avec cette version : 9 tables comparées identiques, une colonne de mesure ajoutée.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-124250-pre-deploy-691a012.sqlite`. Après déploiement : données identiques à
  cette sauvegarde, `quick_check` ok, journal sans erreur, visite navigateur 1280 et 390 px sans erreur.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 4bd09ef` puis `sudo systemctl restart dig`. La colonne ajoutée est
  ignorée par l'ancienne version.

### 6. Test à faire (3 min)

1. Recharge le jeu. Note tes « Blocs manuels » dans Saison.
2. Tape un bloc calmement une ou deux fois, puis finis-le le plus vite possible → **+1 bloc, +1 m**.
3. Saison → « Blocs non comptés » → le détail s'ouvre. Chez toi, l'essentiel est « avant la nouvelle règle ».
4. Fais recharger puis jouer Adrien quelques minutes, puis panel → Anti-bot → sa fiche → « Blocs détruits : d'où viennent-ils ? ».

### 7. Choix faits seul

- L'indication disparaît si le panel repasse à `last_hit` : sa phrase d'explication serait alors fausse.
- Dans le détail, « Tapes trop rapides » couvre tous les coups non valides, sans décrire comment ils sont détectés.

### 8. Décisions demandées

**Aucune décision utilisateur nécessaire.**

### 9. Reste à faire

Relire la mesure quand Adrien aura rejoué, avant toute hausse future du seuil (ta consigne 2a).

**Nettoyage (#138)** : dossier de session `/tmp/dig-session-118-*` (524 Ko), copie de la base et dossiers de travail `release-691a012` et
`ticket-118` supprimés ; branche conservée ; aucun échec.

---

## Session du 26/12/2026 — double-check S52 avant clôture (demande du propriétaire du 26/12)

### 1. État réel

**Déployé en production (SHA `4bd09ef`, 26/12 à 11:33, heure de Bruxelles) — en attente de recette et de tes décisions.**

En bref :

- **Tu avais raison de douter.** Adrien mine bien à la main : sur ses 141 blocs, 1 seul vient de l'Auto-Dig. Mais **61 blocs
  (43 %) ne comptent pas**, car le coup qui les a cassés est arrivé à plus de 8 tapes/s. C'est une règle existante (#74),
  pas une perte de données. bfincoeur tape à environ 6/s : **0 bloc écarté**.
- **Deux vrais défauts trouvés et corrigés** : un arrondi du serveur qui perdait des blocs manuels entiers (15 dans S52,
  au lieu de moins d'un), et la profondeur classée qui restait 1 m derrière le jeu après certains blocs mixtes.
- **La réconciliation est exacte au bloc près** pour les quatre joueurs. Aucun double crédit, aucun mélange de saisons.
- **Aucun score passé n'a été modifié.** Trois décisions t'attendent (§ 8).

### 2. Production auditée (lecture seule, 26/12 de 10:06 à 10:16 UTC)

| Élément | Valeur |
|---|---|
| Version servie pendant l'audit | `1.0.0+be7273c` |
| Saison active | S52 (id 15), 21/12 00:00:00 → 27/12 23:59:59 **UTC**, soit clôture le **28/12 à 00:59:59 heure de Bruxelles** |
| Ligue | ligue unique (`league_mode = single`), base Mimosa ; aucun autre joueur classé, donc aucune autre ligue à vérifier |
| Blocs mixtes | `manual_block_rule = any_hit` (GO #122, appliqué le 07/12) |
| Cadence | « tape trop rapide » au-delà de 8/s sur 3 s (`max_effective_cps`) ; coup sans effet au-delà de 12/s |
| Profondeur | validation active, budget de dégâts appliqué, PV réels en observation |

**« Prof. » au classement** = profondeur de la **saison** validée par le serveur, pas un cumul de carrière. Elle repart à 1 m à
chaque saison, comme celle du jeu. Chaque bloc détruit ajoute 1 m, quelle que soit la façon.

### 3. Réconciliation des quatre joueurs (relevé de 10:16 UTC)

| Joueur | Prof. jeu / classée | Blocs détruits | Manuels déclarés | Finis par une tape trop rapide | Auto-Dig seul | Bombes | Somme | **Validés (classement)** |
|---|---|---|---|---|---|---|---|---|
| lody | 803 / 802 m | 802 | 388 (dont 40 de Rage naturelle) | 276 | 45 | 93 | **802 ✓** | **375** |
| adrien | 142 / 142 m | 141 | 79 | **61** | 1 | 0 | **141 ✓** | **77** |
| bfincoeur | 62 / 62 m | 61 | 60 | **0** | 1 | 0 | **61 ✓** | **60** |
| hugo | 12 / 12 m | 11 | 11 | 0 | 0 | 0 | **11 ✓** | **11** |

- **Ta capture se retrouve à l'identique** : à 10:49 (Bruxelles), adrien était à 83 m / 53 blocs. Soit 82 blocs = 53 manuels +
  29 finis par une tape trop rapide + 0 Auto-Dig.
- Potions de Rage, clés réelles et blocs joués en invité dans S52 : **0** pour les quatre. Les 2 clés de lody sont des essais simulés.
- Les blocs mixtes sont inclus dans « manuels ». Le jeu ne les compte pas à part ; on peut seulement déduire ceux que l'Auto-Dig a
  finis : 5 pour adrien, 1 pour bfincoeur.

**Adrien et bfincoeur, coup par coup :**

| | adrien | bfincoeur |
|---|---|---|
| Période de jeu | 26/12, 10:35 → 11:03 (Bruxelles) | 21/12 et 22/12 |
| Coups reçus par le serveur | 5 338, tactile | 734, souris |
| Coups jugés trop rapides | **2 595 (49 %)** | 0 |
| Écart habituel entre deux tapes | ≈ 80 à 160 ms | ≈ 150 à 220 ms |
| Coups par bloc | ≈ 38 | ≈ 12 |
| Fenêtres réduites par le serveur | 11, dont 2 avec un bloc perdu | 0 |

Le rythme d'adrien est irrégulier, sans aucun clic généré par script ni vérification anti-bot déclenchée (bfincoeur en a réussi deux, sans clic perdu) : rien n'indique autre
chose qu'un humain rapide. Il tape **par rafales** : 42 de ses 61 blocs écartés l'ont été dans des fenêtres de 12 s dont la moyenne
restait sous 8/s.

**Contrôles sans anomalie :**

- Aucun recul de compteur dans les échantillons serveur (144 pour adrien, 103 pour bfincoeur, 500 pour lody), donc aucune remise à
  zéro ni double crédit, malgré 3 changements d'onglet ou d'appareil chez adrien et 51 chez lody.
- Tous les compteurs portent l'identifiant de S52 et repartent de 0 : pas de mélange avec S51.
- Les classements figés de S49, S50 et S51 sont identiques à leur ligne de saison (12 lignes sur 12).

**Ce qui n'est pas reconstructible :**

- Combien des 61 blocs d'adrien avaient reçu au moins un coup valide. C'est probablement la grande majorité (≈ 38 coups par bloc,
  dont la moitié valides), mais le jeu ne l'enregistrait pas.
- Le détail par sauvegarde de lody avant le 25/12 15:07 UTC : seuls les 500 derniers échantillons sont gardés. Les totaux viennent
  alors des sauvegardes de la base.

### 4. Défauts prouvés et corrigés

**A. Blocs manuels entiers perdus par arrondi (serveur).** Au-delà de 8 coups/s en moyenne, le serveur doit réduire les blocs *en
proportion* : 8,02/s au lieu de 8, c'est 0,2 % de moins. Mais le résultat était arrondi vers 0 à chaque sauvegarde, et une
sauvegarde contient souvent un seul bloc : 0,998 bloc devenait **0**. Dans S52, les 15 blocs déclarés mais non validés viennent
**tous** de là (lody 13, adrien 2). La proportion n'aurait retiré qu'environ **0,7 bloc** au total. Désormais la fraction restante
est reportée à la sauvegarde suivante. Le seuil et les alertes ne changent pas, et le total ne dépasse jamais la proportion prévue.

**B. Profondeur classée 1 m derrière le jeu.** Quand le dernier coup manuel et la fin par l'Auto-Dig tombent dans deux sauvegardes,
le bloc était compté mais son mètre attendait le clic suivant. C'est l'écart actuel de lody (803 / 802 m) ; vu aussi chez adrien
pendant une minute. Le mètre est maintenant crédité aussitôt, un seul par sauvegarde. Sans effet sur le rang (#73).

**C. Bloc de Rage naturelle.** Il pouvait être réduit par la cadence des clics voisins alors qu'il est prouvé par un maintien. Aucun
cas réel trouvé dans les échantillons ; corrigé par prévention. Les règles de la Rage (#166) ne sont pas modifiées.

**D. Fiche admin.** La réconciliation ignorait les bombes et signalait à tort « 93 blocs non attribués » pour lody. Bombes, potions et
clés y figurent maintenant, ainsi que l'écart entre blocs déclarés et validés.

**E. Preuve pour la suite.** Le jeu mesure désormais les blocs finis par une tape trop rapide **alors qu'ils avaient déjà reçu un coup
valide**. Aucun effet sur le score. Visible dans la fiche du joueur (panel, Anti-bot) et dans chaque échantillon.

Fichiers : `server/seasons.js`, `server/db.js` (3 colonnes ajoutées), `server/antibot.js`, `server/guestTransfer.js`,
`server/testRuns.js`, `public/js/main.js`, `gameState.js`, `save.js`, `public/admin/admin.js` et `.css`.

### 5. Vérifications

| Cas | Attendu | Contrôle |
|---|---|---|
| Bloc 100 % manuel | +1 manuel, +1 m | navigateur + serveur ✓ |
| Coup valide puis Auto-Dig | +1 manuel, +1 m, une seule fois | navigateur + serveur ✓ |
| Même chose avec F5 ou deux sauvegardes | idem, aussitôt | navigateur (F5), serveur (deux sauvegardes) ✓ |
| Auto-Dig seul | 0 manuel, +1 m | navigateur + serveur ✓ |
| Rafale humaine à 9,7 tapes/s | 0 manuel, bloc « trop rapide », désormais mesuré | navigateur ✓ |
| 13 fenêtres réelles de lody rejouées | 12 validés au lieu de 0 | serveur ✓ |
| 10 à 200 coups/s | jamais plus que la proportion prévue | serveur ✓ |
| Sauvegarde rejouée, blocs sans clic | aucun double crédit ; au plus un bloc reporté par sauvegarde | serveur ✓ |
| Bombe, clé, Rage, runes | règles existantes inchangées | tests existants #146, #182, #166, #144 ✓ |

- Nouveau fichier `test/block-reconciliation-118.test.js` (10 tests ; 8 échouent sur l'ancien code).
- Essai dans le vrai jeu : `test/e2e/manual-block-rule-118.e2e.js`, ordinateur et format téléphone, base jetable.
- **Suite complète** : profil CRITIQUE, 279 fichiers sur 279, **2137/2137** en 14 min 24 s (arbre `3a3130e3cbaa`) ; preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : branche success (https://github.com/ReC82/Dig/actions/runs/51933369626), `develop` success (https://github.com/ReC82/Dig/actions/runs/51934955980), `main` success (https://github.com/ReC82/Dig/actions/runs/51935229100).
- **Non vérifié** : vrai téléphone ; clôture réelle de S52 (elle aura lieu après ce rapport).

**Données des joueurs** : aucune ligne de score, récompense ou sauvegarde réécrite. **API IA** : aucun appel. **E-mails** : aucun.
**Recette UX** : aucun écran joueur modifié. **Bientôt** : aucune annonce (correction). **Changelog joueur** :
`2026-12-26-blocs-manuels-valides`.

### 6. Déploiement

- **SHA sur `develop` et déployé : `4bd09ef`**, branche `fix/118-reconciliation-s52` (commit `351766c`).
- Copie de la base de production démarrée avant déploiement : trois colonnes ajoutées, huit tables de joueurs et de classement
  identiques.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-113256-pre-deploy-4bd09ef.sqlite`.
- Après déploiement : les deux domaines répondent 200 en version `1.0.0+4bd09ef`, base saine, données identiques à la sauvegarde,
  visite navigateur ordinateur et format téléphone sans erreur.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep be7273c` puis `sudo systemctl restart dig`. Les colonnes ajoutées sont
  ignorées par l'ancienne version.
- Procédure de test technique : `node --test test/block-reconciliation-118.test.js`.

**Test à faire (3 min)** :

1. Recharge le jeu, note tes « Blocs manuels » dans Saison, puis casse 5 blocs **calmement** (moins de 8 tapes/s). Après la
   sauvegarde : +5 blocs et +5 m.
2. Tape une fois un bloc et laisse l'Auto-Dig le finir : +1 bloc et +1 m, sans avoir à retaper.
3. Demande à Adrien de recharger puis de jouer quelques minutes à son rythme. Panel → Anti-bot → sa fiche → « Blocs détruits :
   d'où viennent-ils ? » : la ligne « Finis par une tape trop rapide » indique combien étaient déjà touchés par un coup valide.

Classement : **Bloquant MVP public** (clarté du classement).

### 7. Choix techniques faits seul

- **Reporter la fraction** plutôt qu'arrondir au plus proche ou monter le seuil : c'est la seule option qui respecte exactement la
  réduction prévue sans assouplir la limite.
- **Ne pas compter les 61 blocs d'adrien** : ta consigne interdit de relâcher l'anti-bot sans preuve ou arbitrage. J'ai ajouté la
  mesure qui manquait et je te soumets la règle.

### 8. Décisions demandées au propriétaire

1. **Bloc touché par un coup valide, mais fini par une tape trop rapide du joueur.** Aujourd'hui il ne compte pas, alors que le même
   bloc fini par l'Auto-Dig compte. Ton GO du 07/12 et l'annonce aux joueurs disent « au moins un coup valide = compté une fois ».
   a) garder ; b) le compter une fois, pour les nouveaux blocs seulement. **Recommandation : b).** Un autoclicker qui dépasse 8/s
   sans pause n'y gagne rien : aucun de ses coups n'est valide une fois lancé. Limite : un joueur pourrait ralentir une fois par bloc
   puis taper très vite ; la réduction du serveur et la détection d'autoclic restent en place.
2. **Seuil de 8 tapes/s** (déjà posé le 06/12). a) garder ; b) passer à 10 dans le panel, effet immédiat. **Recommandation : a) si tu
   choisis 1b**, puis revoir avec la nouvelle mesure ; sinon b).
3. **Les 15 blocs perdus par arrondi dans S52** (lody +13, adrien +2). a) ne rien toucher ; b) les rendre avant la clôture.
   **Recommandation : a)** : l'ordre du classement au moment du relevé serait le même.

### 9. Restant à faire

- Appliquer la décision 1 ou 2 si tu dis oui (petit changement, avec annonce aux joueurs).
- Rage par potion classée : portée par #166, non traitée ici comme demandé.
- Idée non réalisée : montrer au joueur ses blocs « trop rapides » dans son écran Saison, pour qu'il comprenne l'écart.

**Nettoyage fin de ticket** : 2 éléments supprimés (258 Mo : dossier de session et worktree du ticket) ; conservés 0 ; échecs 0. Le
worktree de release a été retiré à part.

---

## Session du 06/12/2026 (soir), avant la rotation S49 → S50

### 1. État réel

**Déployé en production (SHA `2edd9e0`) — en attente de recette et des décisions 1 et 2.**
La règle de classement en service reste **inchangée** (`last_hit`). En bref :

- **Audit fait et chiffré** : il n'y a **aucune perte silencieuse** dans la chaîne jeu → sauvegarde → serveur → classement.
  Les écarts « profondeur ≫ blocs manuels » viennent de **trois règles existantes** (dont une
  que le propriétaire a demandée en #74), expliquées ci-dessous avec les chiffres.
- **Règle des blocs mixtes livrée en capacité, désactivée par défaut** (`manual_block_rule = last_hit`
  = règle actuelle) : le propriétaire peut passer à `any_hit` (« un coup manuel suffit ») depuis le
  panel, sans redéploiement, **après arbitrage** (voir Décisions).
- **Défaut corrigé** dans le mode `any_hit`, avant toute activation : le serveur aurait refusé un bloc
  mixte quand le coup manuel et la fin par l'Auto-Dig tombent dans deux sauvegardes différentes
  (cas trouvé par l'essai navigateur, détails § 3).
- **Préflight S49 → S50 en lecture seule : GO** (§ 6).

### 2. Audit : la règle réellement appliquée

| Étape | Où | Ce qui se passe |
|---|---|---|
| Coup sur le bloc | `public/js/main.js` `onBlockHit` | Coup refusé sans dégât si vérification anti-bot ouverte, extension détectée ou cadence > 12 coups/s (#74). Sinon `manualClicks + 1`. Coup **« suspect »** si plus de `max_effective_cps` (8) coups/s en moyenne sur 3 s, ou rythme très régulier > 4 coups/s. |
| Bloc détruit par un coup | `handleBlockDestroyed` | Coup normal → `manualBlocks + 1`. Coup suspect → `suspiciousBlocks + 1` (**jamais manuel**, consigne #74). |
| Bloc détruit par l'Auto-Dig | `autoDigTick` | `autoBlocks + 1`, **même si le joueur l'a frappé avant** : règle du **dernier coup** (#73). |
| Profondeur | `GameState.nextDepth` | +1 m par bloc détruit, quel que soit le compteur (manuel, auto, suspect, coffre). |
| Sauvegarde | `save.js` → `POST /api/me/save` | Compteurs cumulés de la saison envoyés tels quels. |
| Serveur | `server/seasons.js` `processAntiCheat` | Blocs validés = blocs déclarés, sauf : plus de blocs que de clics dans la fenêtre (refusé), ou cadence moyenne > 8 clics/s entre deux sauvegardes (réduction proportionnelle). Plafond : profondeur retenue − 1. |
| Classement, missions, badges, profil public | `standings.js`, `missionsLive.js`, `badges.js`, `publicProfile.js` | Tous lisent `MIN(effective_manual_blocks, manual_blocks)` : **même valeur partout**. |
| Invité → compte | `guestTransfer.js` (#95) | Les blocs joués en invité ne sont **jamais** crédités au classement (décision #95) ; la profondeur, elle, est conservée. |

### 3. Exemples chiffrés (base de production, saison S49, lecture seule d'une copie)

Pour les 4 joueurs classés en S49, **chaque bloc détruit est dans exactement un compteur** :

| Joueur (anonymisé) | Profondeur | Blocs détruits | Manuels | Suspects | Auto-Dig | Invité (non classé) | Validés serveur |
|---|---|---|---|---|---|---|---|
| A — nouveau joueur du 06/12 (cas signalé) | 95 m | 94 | **35** | **37** | 2 | **20** | 35 |
| B | 340 m | 339 | 152 | 163 | 24 | 0 | 146 |
| C | 383 m | 382 | 282 | 74 | 26 | 0 | 241 |
| D (plusieurs saisons) | 464 m | — | 274 | 117 | 72 | — | 266 |

Cas signalé (« 77 m mais 32 blocs ») : au moment du signalement, ce joueur avait la même
répartition. Aujourd'hui, à 95 m : 94 blocs = **20 cassés en invité** avant l'inscription (règle #95)
+ **37 cassés par des coups jugés suspects** + 35 manuels + 2 Auto-Dig.

**Cause principale : la règle « coup suspect » au-delà de 8 coups/s.** Ce joueur joue sur téléphone
(100 % tactile), intervalle médian ≈ 110 ms (≈ 9 tapes/s), rythme irrégulier (coefficient de variation
0,68–0,81), score de risque 0, aucun défi anti-bot : profil **humain**. Pourtant 1 394 de ses
3 381 coups (41 %) ont été jugés suspects et la moitié de ses blocs n'ont pas compté. Les joueurs B,
C et D ont aussi 51 %, 28 % et 40 % de coups suspects. Le limiteur de cadence #74 autorise jusqu'à
12 coups/s ; le seuil « suspect » est à 8 : **entre 8 et 12 tapes/s, un humain rapide fait des dégâts
et descend, mais ses blocs ne comptent pas.** L'essai navigateur le reproduit : 39 tapes à
9,7 tapes/s → 15 coups jugés suspects, le bloc final compté « suspect », 0 manuel.

C'est la règle demandée en #74 (« un bloc cassé par un coup suspect n'est jamais crédité comme
manuel ») avec un seuil réglable (`max_effective_cps`, panel → Config → Protections). Je ne l'ai pas
modifiée : c'est une règle de classement et d'anti-triche (décision 2 ci-dessous).

**Cause secondaire : l'Auto-Dig qui termine un bloc.** Avec la règle actuelle (dernier coup), un bloc
frappé à la main puis fini par l'Auto-Dig compte « Auto-Dig ». Dans S49 cela pèse peu (2 à 72 blocs
Auto-Dig par joueur, dont une partie seulement est mixte : le jeu ne le mesurait pas jusqu'ici).

**Réductions serveur (#10) :** B −6, C −41, D −8 blocs validés, par la même limite de 8 clics/s
mesurée entre deux sauvegardes. Le joueur A n'en a eu aucune.

### 4. Changements réalisés

- `public/js/blocks.js` : chaque bloc retient `handHit` (au moins un coup manuel **non suspect**,
  même émoussé). Conservé dans la sauvegarde (F5, autre appareil) **seulement s'il est vrai** :
  format de sauvegarde inchangé sinon ; un ancien bloc sans ce champ vaut `false`.
  `Blocks.autoBreakCountsManual(block, rule)` : vrai seulement en `any_hit` et si `handHit`.
- `public/js/main.js` : `onBlockHit` marque `handHit` ; `autoDigTick` compte le bloc **manuel une seule
  fois** (et non Auto-Dig) si la règle est `any_hit` et que le bloc a été touché à la main. Règle lue
  dans `/api/seasons/current` (`config.manualBlockRule`) ; avant la réponse : `last_hit`. Coups
  refusés (vérification, extension, cadence > 12/s) et coups suspects : **aucune** contribution. Bloc
  cassé par un coup suspect : toujours « suspect ».
- `server/seasons.js` : réglage `manual_block_rule` (`last_hit` par défaut, `any_hit`), validé
  strictement par `PUT /api/admin/config`, journalisé comme tout réglage (ancienne/nouvelle valeur).
  **Anti-autoclic en `any_hit` uniquement** : au plus **un** clic de la fenêtre précédente peut être
  reporté (bloc en cours à cheval sur deux sauvegardes), seulement si le cumul déclaré a un clic
  d'avance sur les blocs. En `last_hit`, contrôle strictement identique à avant.
- `server/db.js` : réglage ajouté `manual_block_rule = last_hit` (INSERT … DO NOTHING, rien d'autre).
- `public/admin/admin.js` : Config → Ligues & saisons : champ « Blocs mixtes (main puis Auto-Dig) ».
  Texte d'aide de `max_effective_cps` corrigé : il disait « le joueur est retiré du classement », ce
  qui est faux (blocs « suspects » côté jeu + réduction des blocs validés côté serveur).
- Tests : `test/manual-block-rule-118.test.js` (11 tests : scénarios client dans les deux règles,
  F5, format de sauvegarde, décompte du cas signalé, réglage serveur, anti-autoclic avec et sans
  report) ; `test/e2e/manual-block-rule-118.e2e.js` (vrai jeu dans Chromium).

### 5. Vérifications

- **Essai navigateur dans le vrai jeu** (serveur de test port 3118, base jetable ; ordinateur
  1280×900 en `last_hit`, smartphone 390×844 en `any_hit`) ; vrais clics sur le bloc et vrai
  `autoDigTick`, compteurs relevés avant/après chaque destruction :

  | Scénario | `last_hit` (actuel) | `any_hit` |
  |---|---|---|
  | A bloc 100 % manuel (3 coups) | manuel +1 | manuel +1 |
  | B 1 coup manuel puis Auto-Dig termine | **auto +1** | **manuel +1** |
  | C Auto-Dig puis dernier coup manuel | manuel +1 | manuel +1 |
  | D 3 coups manuels puis Auto-Dig termine | auto +1 | manuel +1 (une seule fois) |
  | E bloc 100 % Auto-Dig | auto +1 | auto +1 |
  | F coup manuel, F5, Auto-Dig termine le même bloc | auto +1 | manuel +1 |
  | G rafale humaine 9,7 tapes/s, coup final | suspect +1, manuel 0 | (non joué) |
  | Serveur après sauvegarde | 2 déclarés / 2 validés, profondeur = jeu | 5 déclarés / 5 validés, profondeur = jeu |

  Profondeur +1 par bloc dans tous les cas. 4 passages verts consécutifs après correction.
  Le premier passage `any_hit` montrait **5 déclarés / 4 validés** : le scénario F (coup avant
  F5, fin par l'Auto-Dig après) donnait « 1 bloc / 0 clic » dans la fenêtre → refusé. Corrigé par le
  report borné d'un clic (§ 4), couvert par deux tests serveur.
- `npm test` complet : voir § Déploiement (résultats exacts sur le SHA livré).
- Non vérifié : comportement sur un vrai téléphone (le tactile est émulé par la souris dans l'essai).

**Impact sur les données des joueurs : aucun.** Aucun score, classement, récompense ou sauvegarde
réécrit, rien de rétroactif. Les sauvegardes gagnent un champ `block.handHit` seulement quand il
est vrai. Un réglage ajouté.

### Déploiement

- **SHA sur `develop` et déployé : `2edd9e0`** (merge de `1a0b409` + rapport `041274c`), le 06/12 à
  19:33 (Bruxelles), 5 h 30 avant la rotation.
- Tests : `npm test` complet sur le SHA exact (release, sans fichier de clé IA, `HOME` vide) :
  **1340/1340**. Même résultat sur la branche. Essai navigateur #118 : 4 passages verts.
- Copie de la base de production démarrée en mode production (port 3122) : santé OK, version
  `1.0.0+2edd9e0`, empreintes des 6 tables joueurs **identiques** avant/après ; seul ajout : le
  réglage `manual_block_rule = last_hit`. Copie supprimée.
- `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261206-193347-pre-deploy-2edd9e0.sqlite`, `npm ci` inutile (lock inchangé),
  santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+2edd9e0` ;
  `/api/seasons/current` → `manualBlockRule: last_hit` ; journal sans erreur ; `quick_check` = ok ;
  empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; visite navigateur 1280×900 et
  390×844 sans erreur JavaScript.
- **GitHub Actions** : `develop` 2edd9e0 success (https://github.com/ReC82/Dig/actions/runs/47684793344) ;
  `main` 2edd9e0 : voir le commentaire du ticket (run 47686034793 en cours à l'écriture).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep a8c7206` + `sudo systemctl restart dig`
  (aucune migration à défaire ; le réglage ajouté est ignoré par l'ancienne version).

### Test fonctionnel à faire par le propriétaire (5 min)

1. Panel → Config → **Ligues & saisons** : la ligne « Blocs mixtes (main puis Auto-Dig) » affiche `last_hit`.
2. En jeu (compte avec Auto-Dig) : Saison → noter « Blocs manuels ». Taper **une fois** un bloc, laisser
   l'Auto-Dig le finir. Attendu en `last_hit` : blocs manuels **inchangés** (bloc compté Auto-Dig).
3. Facultatif, sur un compte de test, si tu veux voir l'autre règle : mettre `any_hit` dans le panel,
   recharger le jeu (F5), refaire l'étape 2 → blocs manuels **+1**, une seule fois, même si tu fais F5
   entre ton coup et la fin par l'Auto-Dig. **Remettre `last_hit`** si tu n'as pas encore décidé : le
   réglage vaut pour tous les joueurs.
4. Profondeur ≠ blocs : la profondeur avance d'1 m pour **chaque** bloc cassé (manuel, Auto-Dig, coup
   suspect, coffre, invité) ; le classement ne compte que les blocs manuels validés.

### 6. Préflight S49 → S50 (demande du 06/12 soir), lecture seule — **GO**

Simulation complète du planificateur (rotation, figement, points, thèmes, collections automatiques,
actualités, e-mails) sur une **copie** de la base de production à 07/12 00:00:30 UTC (01:00:30
Bruxelles), avec le code servi (`develop` cd921e6 = production a8c7206 + documents seulement), sans
e-mail réel ni IA :

| Point | Résultat |
|---|---|
| Rotation | S49 (id 12) close à 00:00:30 UTC ; **S50 « Saison 50-2026 » (id 13)** 07/12 00:00 → 13/12 23:59:59 UTC |
| Thème S50 | « **Grottes et dés** » (FR/EN/NL/ES), collection « Le Butin des Grottes et des Dés » — Nobel reporté, comme décidé |
| Objets S50 | série `grottes_et_des` publiée, **7 objets** rattachés à la saison 13 (dont 2 à chance croissante côté serveur, comme S49) |
| Trophée #100 | `weekly_trophy_mode` = on, 1 fragment, série S50 éligible (7/7) |
| Pause promotions #98 | appliquée à S49 uniquement : **0 changement de ligue**, trace `promotionPause` enregistrée |
| Classement S49 figé | 4 participants / 4 éligibles, empreinte enregistrée ; points de récompense attribués (barème v2) |
| E-mails #94 | `end:12` (classement intégral, 7 comptes) et `start:13` mis en file |
| Collections auto | pack 2026-W53 publié automatiquement (comportement prévu) |
| CI distante | `main` a8c7206 : success (run 47679360383) ; `develop` cd921e6 : success (run 47680583312) |
| Sauvegarde / retour arrière | sauvegarde vérifiée pré-déploiement de 18:28 ; timer quotidien 03:30 actif |

Aucun NO-GO concret. Points d'attention (pas bloquants) : la règle « coup suspect > 8/s »
continuera en S50 à ne pas compter une partie des blocs des joueurs rapides (décision 2) ; le jeu
garde la règle du dernier coup tant que le propriétaire n'a pas choisi (décision 1).

### 7. Choix techniques faits seul

- **Capacité désactivée plutôt que changement de règle** : le ticket demande un arbitrage avant de
  changer la définition du classement en cours de saison. Le réglage permet de basculer sans
  redéploiement, au moment choisi (idéalement au début d'une saison).
- **Contribution = coup non suspect**, même émoussé (pioche vide, 1 dégât) : c'est bien un coup
  porté à la main ; un coup suspect ou refusé ne compte jamais.
- **Report d'un seul clic** côté serveur en `any_hit` : il n'y a qu'un bloc en cours à la fois, donc
  un seul bloc mixte peut chevaucher deux sauvegardes ; le total blocs manuels ≤ total clics reste vrai.
- **Aucun changement du seuil suspect** ni de la règle #74 : décision du propriétaire.

### 8. Décisions demandées au propriétaire

1. **Blocs mixtes (main puis Auto-Dig)** — options :
   - a) garder `last_hit` (le coup qui casse décide ; actuel) ;
   - b) `any_hit` : un seul coup manuel suffit, le bloc compte une fois comme manuel. Équité : un
     joueur peut taper **une fois par bloc** et laisser l'Auto-Dig faire le reste ; l'Auto-Dig
     (acheté en gemmes) devient alors une force de classement, ce que #73 voulait éviter ;
   - c) (non implémenté) seuil de contribution, par ex. au moins 50 % des PV du bloc à la main.
   **Recommandation : b) seulement à partir d'une nouvelle saison et annoncé**, ou c) si l'équité
   prime. Activation : panel → Config → Ligues & saisons → « Blocs mixtes » = `any_hit`, puis une
   entrée 📰 Actualités → Type au moment de l'activation.
2. **Seuil « coup suspect » à 8 coups/s** — un humain rapide sur téléphone (9–10 tapes/s) perd jusqu'à
   la moitié de ses blocs. Options : a) garder 8 ; b) monter `max_effective_cps` à 10 (ou 12 = limite
   de frappe #74) dans le panel, sans redéploiement — effet immédiat sur les nouveaux coups, rien de
   rétroactif ; un autoclicker reste bridé à 12 coups/s, détecté par #91/#92 et vérifié par les défis.
   **Recommandation : b) 10**, au début de S50, puis observer le journal Anti-bot une semaine.
3. **Aucune correction rétroactive proposée** pour S49 : les blocs « suspects » ne sont pas
   distinguables a posteriori d'un vrai autoclic sans enquête par joueur.

### 9. Restant à faire

- Selon les décisions 1 et 2 : bascule dans le panel + annonce joueur (changelog) le jour choisi.
- Après lancement : afficher au joueur, dans sa fiche saison, ses blocs « non comptés » (suspects,
  invité) pour qu'un écart profondeur/blocs ne surprenne plus (amélioration, non faite ici).

Classement : **Bloquant MVP public** pour la clarté du classement (décisions 1 et 2), le code livré
n'étant qu'une capacité.
