# Ticket #148 — GameDev Craft : intégration contrôlée des skills et audit global de Dig

- Ticket : [#148 — [P1] GameDev Craft — intégration contrôlée des skills et audit global de Dig](https://github.com/ReC82/Dig/issues/148)
- Session DIGORCH du 18/12/2026 · branche `feature/148-gamedev-craft`
- Annexe chiffrée (phase 3) : [`2026-12-18_ticket-148-simulations.md`](2026-12-18_ticket-148-simulations.md)
- Doc permanente des skills : [`docs/GAMEDEV-CRAFT.md`](../GAMEDEV-CRAFT.md)

## 1. État réel

**Intégré dans `develop` — non déployé, comme demandé par le ticket** (« intégration outillage autorisée sur develop ;
pas de fusion/déploiement production ni changement gameplay sans validation »). Aucun changement de jeu, de barème,
de réglage ni de données joueurs. SHA sur `develop` : voir §4 (renseigné à l'intégration).

## 2. Résumé

| Phase | Résultat |
|---|---|
| 1. Examen upstream + intégration | Dépôt upstream entièrement relu (19 skills, installateur, tests, docs, licences) au SHA `3657dd668099efae6ab61447f7cbbc8040020cee`. **9 skills retenus**, 10 écartés (motifs §3.2). Copies exactes dans `.claude/skills/`, provenance et licence MIT dans `third_party/gamedev-craft/`, test d'intégrité dans `npm test`. Invocation réelle prouvée (§3.4). |
| 2. Audit jeu (lecture seule) | Parcours mesurés PC 1280×900 et mobile 390×844 sur serveur et base de test : 7 constats classés (2 P1, 5 P2) + forces observées (§5). |
| 3. Audit économique | Simulateur reproductible à graine fixe 10/30/120/300 min/j × 1/7/30/90 jours (annexe). Résumé §6. |
| 4. Routage | Table par type de ticket + audit global seulement sur demande (`disable-model-invocation`), section courte dans `CLAUDE.md`. Coût mesuré : **≈ 490 jetons d'entrée par session** (§3.4). |
| 5. Test visuel Codex/Astra | **Proposition seulement**, aucun appel d'API, aucune image (§7). |

## 3. Phase 1 — skills GameDev Craft

### 3.1 Examen de l'upstream (contenu externe traité comme non fiable)

- Dépôt : https://github.com/ndragun92/gamedev-craft — 4 commits (17–18/12/2026), auteur unique, très récent (aucun
  historique de maintenance : raison de plus d'épingler le SHA et de ne rien mettre à jour automatiquement).
- Cloné dans un dossier temporaire vide, **aucun script lancé** sauf la suite de tests hors ligne upstream
  (`python3 -I -B -m unittest`, 7 tests OK, après lecture : elle ne fait que copier dans des dossiers temporaires).
- Contenu : 19 `SKILL.md` (21 à 69 lignes chacun, Markdown pur), `tools/install.py` (bibliothèque standard, aucune
  requête réseau, refuse d'écraser), `tests/`, `docs/` (60 questions, guide « director »), 3 captures JPEG sous
  licence séparée.
- Recherches effectuées : frontmatter (`allowed-tools`, hooks, commandes `!`), URL, `curl`/`wget`/`sudo`/`rm`,
  secrets/jetons, consignes d'ignorer les instructions, caractères Unicode invisibles ou de contrôle
  bidirectionnel : **rien de dangereux**. Seule clé de frontmatter : `name` + `description`. Les skills
  rappellent eux-mêmes de ne rien publier ni modifier sans autorisation (« A request for an audit alone does not
  authorize edits… »).
- Compatibilité : format Agent Skills, découvert par Claude Code 2.1.352 dans `.claude/skills/<nom>/SKILL.md`.
- Points de vigilance retenus : `gamedev-craft-director` pousse à déléguer à d'autres clients (Codex) et à gérer
  sa propre file → concurrent de DIGORCH ; `gamedev-craft-shipping` réécrit un circuit de livraison qui existe déjà
  (changelog #102, `deploy.sh`) → écartés tous les deux.

### 3.2 Inventaire et décision (19 skills)

Retenus (9) : `gamedev-craft-audit` (sur demande seulement), `gamedev-craft-loot`, `gamedev-craft-feedback`,
`gamedev-craft-onboarding`, `gamedev-craft-visual-readability`, `gamedev-craft-playtesting`,
`gamedev-craft-loading`, `gamedev-craft-controls`, `gamedev-craft-vertical-slice`.

Écartés (10) : `shipping` (doublon DIGORCH), `director` (orchestration concurrente), `frame-pacing` et `audio`
(utiles plus tard, sur ticket dédié), `coop` (pas de session temps réel), `recovery` (ni échec ni cinématique),
`encounters` (pas d'ennemis ; à revoir si combats #135), `movement`, `level-design`, `character-animation` (sans
objet pour un clicker 2D). Le tableau motivé complet est dans `docs/GAMEDEV-CRAFT.md`.

### 3.3 Fichiers ajoutés / modifiés

| Fichier | Rôle |
|---|---|
| `.claude/skills/gamedev-craft-*/SKILL.md` (9) | Copies octet pour octet du SHA audité ; seul écart : `disable-model-invocation: true` sur l'audit. |
| `third_party/gamedev-craft/LICENSE`, `PROVENANCE.md`, `upstream-sha256.txt` | Licence MIT, origine, SHA épinglé, empreintes des 19 fichiers upstream, procédure de mise à jour manuelle. |
| `docs/GAMEDEV-CRAFT.md` | Inventaire motivé, routage par type de ticket, activation, retour arrière. |
| `CLAUDE.md` | Section courte « Skills GameDev Craft : usage ciblé (#148) ». |
| `test/gamedev-craft-skills-148.test.js` | Intégrité (empreintes = upstream), un seul fichier par skill, non exécutable, frontmatter sans permission, liste = doc, licence présente. |
| `test/e2e/audit-148-journey.e2e.js`, `test/e2e/audit-148-tutorial.e2e.js` | Parcours de mesure de la phase 2 (hors `npm test`, serveur de test obligatoire). |
| `tools/balance/gamedev-craft-148-sim.js`, `test/gamedev-craft-148-sim.test.js`, crochets facultatifs dans `tools/balance/economy-sim.js` | Phase 3 (voir annexe). Les deux crochets (`onBlock` enrichi, `onDayEnd`) sont sans effet quand ils ne sont pas fournis : les simulateurs existants donnent les mêmes résultats. |

### 3.4 Preuves d'invocation et coût (Claude Code 2.1.352, modèle Haiku, `claude -p`, sans outil)

| Essai | Dossier | Résultat |
|---|---|---|
| Lister les skills `gamedev-craft-*` visibles par le modèle | worktree du ticket | Les **8** skills invocables listés ; `gamedev-craft-audit` **absent** (preuve que `disable-model-invocation` le cache au modèle). |
| Même question | worktree `develop` (sans skills) | `NONE`. |
| `/gamedev-craft-audit …` (invocation explicite) | worktree du ticket | Le modèle restitue le titre exact du skill (« # Audit a game against a high production bar ») : contenu chargé à la demande. |
| Tâche « régler la table d'un coffre », outil Skill seul autorisé | worktree du ticket | Le modèle appelle de lui-même `Skill(gamedev-craft-loot)` et cite sa première étape (fonction de récompense réelle + liste de graines). Routage automatique vérifié. |
| Coût : même prompt « OK » | develop vs ticket | 33 562 → 34 048 jetons d'entrée : **+486 jetons/session** (descriptions), soit < 1,5 %. Un skill chargé : +400 à +1 700 jetons. Durée inchangée (≈ 1,5 s). Coût total des essais : ≈ 0,03 $. |

Conflits : aucun avec `CLAUDE.md` (les skills sont des méthodes, sans permission ni règle de livraison) ; la
section ajoutée dans `CLAUDE.md` rappelle que les règles du projet et du superviseur priment.

**Activation réelle pour DIGORCH** : les sessions démarrent dans `/home/ubuntu/Dig` (= `main`). Les skills ne
seront vus par les sessions qu'**après** passage de ce commit en production (décision 1, §9). Dans un worktree
basé sur `develop`, ils sont déjà actifs. Constaté pendant ce ticket : le sous-agent de la phase 3, démarré depuis
`/home/ubuntu/Dig`, n'a pas pu charger `gamedev-craft-loot` (« skill inconnu ») alors qu'il travaillait dans le
worktree — la découverte dépend du dossier de **démarrage** de la session ; il a appliqué la méthode en lisant le
fichier.

**Retour arrière** : `git revert` du commit #148 (ou suppression des fichiers listés en §3.3). Aucune donnée ni
réglage concerné.

## 4. SHA, branche, procédure de test

- Branche : `feature/148-gamedev-craft` (`a39e8d1`) · **SHA sur `develop` : `a62a7bc`** (fusion `--no-ff`, arbre
  identique au SHA testé).
- Tests locaux : `npm test` complet **1687/1687** sur le worktree (≈ 13 min) ; les 2 nouveaux fichiers de test (10 tests)
  aussi verts sans fichier de clé IA (`HOME` temporaire) ; `node scripts/check-player-changelog.js` : 61 entrées valides.
- GitHub Actions : branche `a39e8d1` **success** (https://github.com/ReC82/Dig/actions/runs/50327505996) ; `develop`
  `a62a7bc` **success** (https://github.com/ReC82/Dig/actions/runs/50327529474).
- Version servie en production : `1.0.0+8942568` (inchangée : ticket non déployé, comme demandé).
- `npm test` (inclut `test/gamedev-craft-skills-148.test.js` et `test/gamedev-craft-148-sim.test.js`).
- Invocation : dans un worktree de `develop`, `claude` puis `/gamedev-craft-loot <question>` ; `/gamedev-craft-audit`
  doit être proposé à la saisie de `/gamedev-` mais jamais chargé spontanément.
- Parcours phase 2 (jamais contre la production) :
  ```sh
  D=$(node scripts/storage-hygiene.js scratch 148)
  DB_FILE=test-148.sqlite PORT=3148 node server/index.js &
  PW=<…/node_modules/playwright-core> BASE=http://127.0.0.1:3148 OUT=$D node test/e2e/audit-148-journey.e2e.js   # ≈ 6 min
  PW=<…> BASE=http://127.0.0.1:3148 OUT=$D node test/e2e/audit-148-tutorial.e2e.js                               # ≈ 40 s
  ```

## 5. Phase 2 — audit global du jeu (lecture seule)

**Périmètre et preuves.** Build `develop` `f39bd50` (= contenu en production au moment de l'audit, hors rapports),
serveur de test local (port 3148, base `test-148.sqlite` neuve), Chromium 1248 headless, comptes invités et un compte
inscrit jetables. Ordinateur 1280×900 (souris) et smartphone portrait 390×844 (tactile). Méthode du skill
`gamedev-craft-audit` : **observé** = mesuré ou vu sur capture ; **inféré** = déduit du code ou d'une mesure
partielle ; **non testé** = hors périmètre. Captures et mesures brutes : produites dans le dossier de session
(non versionnées, reproductibles avec les scripts §4).

### 5.1 Mesures

| Mesure | PC 1280×900 | Mobile 390×844 |
|---|---|---|
| Premier écran | Choix de langue (4 drapeaux) | idem |
| DOMContentLoaded / load (réseau local, sans latence) | 697 / 701 ms | 651 / 653 ms |
| Chargement | 53 scripts, 65 requêtes, ≈ 2,0 Mo transférés (≈ taille décodée : pas de compression sur le serveur de test) | idem |
| Tutoriel | Proposé (« Passer » / « Découvrir le jeu »), 6 étapes, toutes actionnables, terminé en ≈ 7 s en jouant | idem |
| 1er bloc cassé | 1,0 s | 0,9 s |
| Après 60 s à ≈ 3,5 coups/s | 11 blocs, 12 m, 631 pièces (dont un coffre « Vieille caisse » de 112 pièces) | 12 blocs, 13 m, 127 pièces |
| Interruptions pendant la 1re minute | 1 fenêtre de coffre à fermer (« Récupérer ! ») | aucune |
| Débordement horizontal (6 onglets) | aucun | aucun |
| Cibles tactiles < 44 px (mobile) | — | 4 à 12 par onglet (détail 5.2) |
| Erreurs console / page | 0 | 0 |
| F5 (invité) | progression conservée | conservée |
| Mouvements réduits | — | flocons coupés, animation du bloc remplacée (`rm-hit`) |
| Processeur ralenti ×4 (CDP), 20 s de minage | — | load 2,5 s ; images : médiane 16,7 ms, p95 49,9 ms, p99 83,3 ms, pire 133 ms ; 25 images > 50 ms ; 20 tâches longues (max 121 ms, total 1,4 s) ; tas JS 8 Mo |

### 5.2 Constats priorisés

Aucun bloquant (pas de perte de progression, pas de blocage, pas d'erreur) dans le périmètre testé.

**P1-1 — Fenêtre « Les duels PvP sont arrivés ! » imposée à un compte tout neuf** · *observé*
- Compte inscrit neuf, premier chargement (390×844) : la fenêtre `pvp-intro` s'ouvre d'office (≈ 3–6 s), avant le
  moindre coup de pioche, et bloque toute la navigation jusqu'à « Plus tard ». Cause (code) : `public/js/pvp.js`
  appelle `_showIntro()` dès que `introSeen` est faux, sans condition de progression ni d'attente du tutoriel.
- Impact : la première minute d'un nouvel inscrit (collègues, bêta) parle de duels et de fragments au lieu du
  minage ; elle se superpose potentiellement à la proposition de tutoriel. Lié : #126, #79, #84.
- Plus petit changement : ne montrer l'intro qu'après N blocs manuels (ou tutoriel terminé/passé) et jamais par-
  dessus une autre fenêtre. Condition de réussite : compte neuf → aucune fenêtre PvP avant N blocs ; joueur établi
  → intro une seule fois comme aujourd'hui. Effort : faible. Skill : `gamedev-craft-onboarding`.

**P1-2 — Cloche « 9+ » pour un invité qui découvre le jeu** · *observé, cause confirmée dans le code*
- Invité neuf : la cloche affiche « 1 » à l'arrivée puis « 9+ » ; le panneau liste 29 nouveautés + 6 corrections +
  3 « Bientôt » datant d'avant sa première visite. Cause : `public/js/news.js` `_unread()` compte tout comme non lu
  tant qu'aucune date de lecture locale n'existe (`!seen`). Compte inscrit neuf : non mesuré.
- Impact : bruit et fausse urgence pour un nouveau venu ; dévalorise les vraies annonces. Lié : #102, #121, #50.
- Plus petit changement : à la première visite, initialiser la date de lecture à « maintenant » (ne garder que
  « Bientôt » visible). Réussite : invité neuf → badge vide ou ≤ nombre d'annonces Bientôt ; nouveauté publiée
  après sa visite → badge 1. Effort : faible. Skill : `gamedev-craft-feedback`.

**P2-1 — Fluidité sur mobile modeste pendant le minage** · *observé sous émulation, appareil réel non testé*
- Processeur ×4 : p95 = 50 ms (3 images manquées), 25 images > 50 ms et 20 tâches longues en 20 s de minage.
  Cause non établie (candidats inférés : mises à jour DOM à chaque coup, textes flottants, flocons, journal).
- Vérification : profil Performance Chrome sur un appareil Android d'entrée de gamme, même parcours, avant/après ;
  ticket dédié avec le skill `gamedev-craft-frame-pacing` (écarté pour l'instant, à ajouter alors). Effort : moyen.

**P2-2 — Poids du premier chargement : 53 scripts, 65 requêtes, ≈ 2 Mo** · *observé (serveur de test) ; compression
nginx en production non vérifiée*
- Sur 4G réelle, estimation *inférée* 3–5 s avant le premier coup (le service worker #21 accélère les visites
  suivantes). Vérification : `curl -sI --compressed` sur la production + mesure WebPageTest/Lighthouse mobile.
  Pistes : compression gzip/brotli si absente, différer les modules non utilisés au premier écran (village,
  créatures, PvP, admin d'icônes). Skill : `gamedev-craft-loading`.

**P2-3 — Petites cibles tactiles** · *observé*
- `?` d'aide 28×28, « Recharger » 74×24, boutons d'achat de coffre 29 px de haut, « Réclamer » des missions 30 px
  de haut. Conforme au minimum WCAG 2.2 AA (24 px) mais sous les 44 px recommandés sur mobile. Polish.

**P2-4 — Ordinateur : colonne mobile de 440 px au centre de 1280 px** · *observé, choix probablement voulu*
- Rien à corriger ; option future : utiliser les côtés (journal, missions) sur grand écran. Polish, après lancement.

**P2-5 — Incitation à la première amélioration** · *observé*
- Après 60 s le joueur a 127–631 pièces (Pioche niv. 2 = 100) mais seul un point rouge sur « Amélios » le signale
  hors tutoriel. Le tutoriel (étape 3) couvre ce cas ; un joueur qui passe le tutoriel ne le voit pas.
  Vérification : test avec 3 joueurs qui passent le tutoriel → délai avant le premier achat. Polish.

### 5.3 Forces observées (à préserver)
Aucune erreur console, aucun débordement, progression invitée conservée au rechargement, langue choisie avant
tout, tutoriel court (6 étapes) actionnable et facultatif, premier bloc cassé en < 1,1 s, coffre dès la première
minute, mouvements réduits respectés, minage au clavier (Entrée/Espace, code), village en plein écran clair (étapes
et ressources manquantes affichées).

### 5.4 Non testé / limites
Appareils réels, réseau réel, audio, rétention multi-jours de vrais joueurs, duels joués, échanges, compagnies,
construction du village au-delà de 0 ressource (boutons « Rupture » vus sur la base de test : stock de test,
non représentatif), retour après absence avec Auto-Dig, comptes à forte progression, langues NL/EN/ES, admin.
Le passage 3 → 5 du tutoriel dans la mesure vient du script (clic sur l'onglet puis « Suivant ») : pas un défaut.

## 6. Phase 3 — audit économique (résumé ; détail dans l'annexe)

Outil : `node tools/balance/gamedev-craft-148-sim.js --runs 100 --seed 148` (≈ 100 s, 133 Mo ; deux exécutions →
tableaux identiques), moteur `economy-sim.js` + réglages de production lus en lecture seule (copie supprimée),
recettes réelles du village, liste réelle des bombes. 100 joueurs par case, profils 10/30/120/300 min/j × 1/7/30/90 j.
Méthode du skill `gamedev-craft-loot` (graines, cohortes, sécheresses, contrôle (1 − p)^n, bornes). Détail, hypothèses,
limites et tableau d'accords/contradictions : [annexe](2026-12-18_ticket-148-simulations.md).

| | 10 min/j | 30 min/j | 120 min/j | 300 min/j |
|---|---|---|---|---|
| Profondeur à 7 j | 285 m | 621 m | 1 257 m | 2 477 m |
| Blocs au clic 7 j · 90 j | 284 · 4 097 | 620 · 8 806 | 1 236 · 23 250 | 2 388 · 39 333 |
| Pièces effacées aux remises de saison (90 j) | 16 % | 80 % | 88 % | 87 % |
| Fragments à 90 j (niveaux de reliques /30) | 24 (2) | 63 (5) | 2 735 (30) | 16 783 (30) |
| Village complet | J44 | J23 | J15 | J13 |

- **P0 : aucun.** Pas de boucle créatrice de valeur, pas de pay-to-win, jeu gratuit jouable (10 min/j : 285 m en 7 j,
  100 % des coups à pleine puissance, 1er objet de collection en ≈ 1 min), aucune pénalité d'absence hors pièces de saison.
- **P1** : (1) 80–88 % des pièces gagnées par tout joueur ≥ 30 min/j sont effacées aux remises ; tous les puits
  réunis < 15 % (✅ #129, #147 ; ⚠️ #136 : le barème du village en pièces ne freine personne) ; (2) le coffre rare de la
  boutique est un convertisseur illimité pièces → fragments → reliques : +32 % de blocs au clic dès la 1re semaine pour
  un 30 min/j qui l'utilise (⚠️ nuance #147, qui jugeait ces coffres sur les pièces rendues) ; (3) les recharges restent
  le 1er levier des intensifs (−53,5 % sans elles ; ✅ #129) ; (4) marché des matériaux inerte (0 vente à 2 %, stock
  commun 0) et village limité par les matériaux de surface (✅ #134, #136) ; (5) fragments sans usage pour les actifs
  (15 166 en trop à 90 j) mais rares pour l'occasionnel (24 en 90 j) : un même prix en fragments (#135) a un sens opposé.
- **P2** : gemmes de l'occasionnel absorbées par l'Auto-Dig, 7e niveau des arbres inatteignable ; pétard sans intérêt
  au-delà de la surface (#146) ; runes = puits négligeable (#144) ; collection 7/7 conforme au contrôle (1 − p)^n ;
  trophées +1 % sans plafond (#100) ; #145 et #68 neutres ; sécheresse de fragments de l'occasionnel ; grands nombres
  loin de la limite des entiers sûrs (#113, non testé sur `wallet.js`).
- Options (non appliquées, aucun prix proposé) : annexe §7. Anticipation village/chaînes de production/créatures :
  annexe §6.

## 7. Phase 5 — proposition de test visuel comparatif minage/coffres (Codex/Astra) — rien lancé

Dépend de l'évaluation séparée d'Astra. Proposition, **sans API payante, sans image générée, sans déploiement** :
1. Base : les captures de référence produites par `audit-148-journey.e2e.js` (bloc, coffre ouvert, boutique des
   coffres) en 390×844 et 1280×900, même graine et même compte de test.
2. Question à poser au relecteur visuel (méthode `gamedev-craft-visual-readability` + section « Check recognition »
   de `gamedev-craft-loot`) : en 1 s, peut-on dire (a) quel bloc on mine et ses PV restants, (b) la rareté d'un coffre
   sans la couleur (capture en niveaux de gris), (c) le gain total d'une ouverture de coffre ?
3. Exécution : une session Codex/Astra **lancée par le propriétaire** reçoit les captures et la grille ; elle rend
   un tableau de lecture (erreurs, temps estimé, suggestions) sans modifier le dépôt. Claude intègre ensuite au plus
   une variante par ticket, comparée sur la même capture.
4. Coût : uniquement l'abonnement existant du propriétaire ; aucune génération d'image. Décision 3 (§9).

## 8. Choix techniques faits seul
- **9 skills retenus plutôt que 19** : réduire le bruit de routage et le coût ; les écartés restent disponibles au
  SHA épinglé si un ticket en a besoin.
- **`disable-model-invocation` sur l'audit** : seul moyen natif d'empêcher un audit global spontané tout en gardant
  `/gamedev-craft-audit` disponible ; c'est l'unique modification du texte upstream, testée.
- **Copie manuelle + test d'empreintes** plutôt que l'installateur Python : aucune exécution de code tiers, et
  toute dérive (édition locale ou mise à jour) est détectée par `npm test`.
- **Pas de `docs/lessons.md` upstream** : ses liens visent des skills écartés.
- **Parcours e2e versionnés** (hors `npm test`) : rejouer l'audit à l'identique au prochain jalon (suivi « fixed /
  unchanged » demandé par le skill d'audit).

## 9. Décisions demandées au propriétaire
1. **Mise en production de l'outillage** (pour que les sessions DIGORCH voient les skills) : (a) avec le prochain
   déploiement ordinaire de `develop` — *recommandé* (aucun effet joueur, retour arrière = revert) ; (b) attendre
   la séparation dev/test #140.
2. **Constats P1-1 (intro PvP) et P1-2 (cloche invité)** : ouvrir deux petits tickets de correction UX ? *Recommandé :
   oui* (faible effort, première minute des nouveaux joueurs).
3. **Test visuel Codex/Astra (§7)** : le lancer vous-même quand l'évaluation Astra sera faite ? *Recommandé : oui,
   avec la grille ci-dessus, sans génération d'image.*
4. **Économie** (aucune décision de barème prise ici) : (a) limiter par saison le coffre rare de la boutique
   (*recommandé*, simple et lisible) ou l'assumer comme rattrapage expliqué en jeu ; (b) les autres options (plafond
   quotidien des recharges #129, barème D des matériaux #134, puits de fragments) restent celles des tickets cités —
   tableau complet : annexe §7.

## 10. Nouveaux tickets proposés (non créés)
- UX : « Intro PvP seulement après N blocs / tutoriel » (P1-1) ; « Cloche : pas d'arriéré pour un nouveau joueur »
  (P1-2) ; « Profilage fluidité mobile d'entrée de gamme » (P2-1) ; « Poids du premier chargement : compression et
  chargement différé » (P2-2) ; « Cibles tactiles ≥ 44 px » (P2-3).
- Économie : « Limite par saison du coffre rare de boutique » (P1-2) ; « Puits de pièces de fin de saison non
  compétitif » (P1-1, avec le village) ; « Recettes du village recalibrées sur les matériaux réellement disponibles »
  (P1-4, avec #134) ; « Puits cosmétiques de fragments » (P1-5, avec #135/#136). Chacun exige d'abord une décision
  d'économie du propriétaire.

## 11. Classement MVP
Tout ce ticket est **« Après lancement »** (outillage et audit). Parmi les constats, P1-1 et P1-2 touchent la
première minute des nouveaux joueurs : à traiter avant une ouverture plus large (classement proposé : « Bloquant MVP
public » léger, à confirmer par le propriétaire).

## 12. Changelog joueur et onglet Bientôt
Aucune entrée : changement purement outillage/documentation (`Changelog-joueur: aucun (outillage Claude et audit en
lecture seule)` dans les commits). Aucune annonce Bientôt : aucune fonctionnalité joueur démarrée.

## 13. Hygiène du stockage
Fichiers temporaires dans le dossier de session `dig-session-148-*` (clone upstream, captures, mesures, sorties
`claude -p`), serveur de test arrêté. Écart à signaler : pendant son nettoyage, le sous-agent de la phase 3 a lancé
`rm -rf tmp.*` (joker interdit par `CLAUDE.md`) **dans le dossier de session** ; il ne visait que le HOME temporaire
vide qu'il venait de créer, rien d'autre n'a été touché (de même, le HOME temporaire du test « sans clé IA » a été
supprimé par une boucle sur `home.*` limitée au dossier de session). Bilan `storage-hygiene.js end-ticket 148 --apply` :

> **Nettoyage fin de ticket #148** : 2 élément(s) supprimé(s) (11.9 Mo) · conservés 1 · échecs 0
> - supprimé : dossier de session `/tmp/dig-session-148-…` (9.2 Mo)
> - supprimé : base de test du worktree `…/ticket-148/server/data/test-148.sqlite` (2.7 Mo)
> - conservé : worktree du ticket (supprimé ensuite avec `--remove-worktree` après intégration du rapport)

