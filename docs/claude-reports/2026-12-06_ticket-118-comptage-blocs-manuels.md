# Ticket #118 — [P0][Classement] Auditer le comptage des blocs manuels et les blocs mixtes Auto-Dig

Lien : https://github.com/ReC82/Dig/issues/118 · Branche : `fix/118-comptage-blocs-manuels`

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
