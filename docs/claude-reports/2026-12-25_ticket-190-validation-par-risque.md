# Ticket #190 — Réduire drastiquement les temps de test : validation proportionnée au risque, preuve unique

- Ticket : https://github.com/ReC82/Dig/issues/190 — [P0][DIGORCH/CI]
- Branche : `feature/190-validation-par-risque`
- Classement : **Bloquant pour la cadence de livraison** (chaque ticket en profite), aucun impact joueur.

## 1. État réel

**Déployé en production (`ffe0524`, 25/12 19:48 Bruxelles) — en attente de recette.** Politique permanente
appliquée dès ce ticket (preuve unique branche → develop → release → main, CI répartie). Aucun changement de jeu.

## 2. Diagnostic mesuré (avant)

Mesures **prises dans les journaux** des sessions DIGORCH du 24–25/12 (`~/.local/state/dig-orch/sessions/*.jsonl`,
nouvel outil `scripts/session-timeline.js`, durée murale sans double compte), dans les runs GitHub Actions
(`gh run list/view`) et par une suite complète locale chronométrée par fichier.

| Session | Durée | Temps mural avec une suite complète locale en cours | Suites complètes lancées |
|---|---|---|---|
| #136 Mes Diglings (25/12 15:11) | 78 min | 44,5 min (15,1 + 13,2 + 16,2 min) | 3 (branche ×2, release HOME isolé) |
| #48-J (25/12 16:29) | 65 min | 48,6 min | 3 |
| #168 (25/12 10:03) | 88 min | 58,5 min | 4+ |
| #165 (24/12 22:34) | 107 min | 75,2 min | 6 |
| #164 (24/12 21:33) | 61 min | 44,3 min | 4 |
| #166 (25/12 00:22) | 58 min | 41,4 min | 5 |
| #167 (25/12 01:20) | 50 min | 30,1 min | 4 |
| #157 / #154 / #153 / #163 | 66 / 58 / 86 / 80 min | 47,5 / 45,0 / 55,9 / 48,3 min | 4–5 |

- **Cause principale prouvée : la répétition**, pas la taille des changements. Les consignes imposaient une suite
  complète sur la branche, une sur develop, une sur la release, plus `HOME=$(mktemp -d) npm test` (#111) — sur un
  contenu souvent **identique** (merge `--no-ff` d'une branche à jour = même arbre Git ; release = develop).
  Une suite complète locale prend **12 à 16 min** (2 vCPU partagés, swap 1,7 Go/2 Go utilisé) ; mesure de ce
  ticket : **13 min 38 s, 1 949 tests, 238 Mo RSS max**. Ce n'est pas un blocage CPU/mémoire ponctuel : la charge
  moyenne était 0,2–1,5 pendant les mesures.
- **CI** : 3 runs identiques par livraison (branche, develop, main — même SHA ou même arbre), 7 à 10 min chacun
  (dont `npm ci` 45 s et tests 6 min 30 s en un seul job). Le dépôt est **public** : minutes GitHub gratuites.
- Les attentes `sleep 240…600` des sessions attendaient les suites **locales** (pas la CI).
- `npm run check` lançait **618 processus Node** (`xargs -n1 node --check`) : 25 s locales à chaque appel.
- **Faux échec trouvé** : un lanceur interrompu laissait un `server/index.js` orphelin sur son port fixe ; la suite
  suivante interrogeait ce serveur périmé (`#43 SMTP partagé`, port 3243, échec reproductible tant qu'il vivait).
- Fichiers les plus lents (local) : `season-rotation` 80 s, `icon-studio` 71 s, `antibot-lot-c` 66 s, `deploy` 40 s,
  `icon-studio-manual-quota-110` 36 s, `s50-nobel-candidate-112` 31 s, `ai-text-model-143` 30 s,
  `antibot-autoclicker-recipe` 22 s, `shutdown-signal-111` 19 s, `pvp-http-126` 17 s (`test/.timings.json`).
- Ports fixes en collision dans la suite (ex. 3196 et 3193 utilisés par deux fichiers) : **augmenter
  `--test-concurrency` localement serait faux** — non fait.

## 3. Ce qui est livré

| Élément | Fichier | Effet |
|---|---|---|
| Point d'entrée unique | `scripts/validate.js` (`npm run validate`) | plan → preuve réutilisée ou tests du profil, HOME isolé, avancement/ETA toutes les 60 s, alerte > 15/30 min, preuve seulement si vert, `--status`, `--plan`, `--full` |
| Plan par risque | `scripts/test-plan.js` | RAPIDE / STANDARD / CRITIQUE sur le diff réel (copie de travail comprise), classement conservateur, sélection (require directs + inverses, mentions, n° de ticket, socle d'invariants), répartition CI par durées |
| Preuves | `scripts/test-proof.js` | clé = arbre Git du contenu réel + `package-lock.json` + Node + plateforme + profil + HOME isolé ; réutilisation si identique ou `.md` inertes seuls ; jamais un rouge |
| Syntaxe | `scripts/check-syntax.js` (`npm run check`) | 1 processus : **25 s → 1,2 s** ; un fichier refusé est re-vérifié par `node --check` (verdict identique, ESM détecté par Node 22 compris) |
| Lanceur | `scripts/run-tests.js` | groupe de processus : plus d'orphelin après fin/interruption ; options `--…` transmises à `node --test` |
| Rapporteur | `scripts/test-timing-reporter.js` | durée murale par fichier + fichier d'avancement (ETA) |
| CI | `.github/workflows/ci.yml` | `plan` → `quick` ∥ `Suite complète 1..4/4` (runners isolés) → **`Verdict (PROFIL…)`** ; preuve CI réutilisée sur arbre identique ; nuit 02:40 UTC sur develop ; `nightly-alert` |
| Alerte de nuit | `scripts/nightly-alert.sh` | un seul ticket « [P0][Auto] Régression complète de nuit en échec » ouvert (sinon commentaire) |
| Diagnostic | `scripts/session-timeline.js` | chronologie mesurée d'une session (phases, appels les plus longs, `--now` = phase en cours) |
| Suite | `test/season-rotation.test.js` | requête préparée une fois dans la boucle minute par minute (mêmes assertions) |
| Politique | `CLAUDE.md` (#190), `docs/OPERATIONS.md` | règle permanente, profils, ordre conseillé, retour arrière |
| Tests | `test/validation-par-risque-190.test.js` (9 tests) | classement, plan, répartition, preuves (refus rouge/lockfile/Node/profil/âge/HOME), arbre réel, syntaxe ≡ `node --check`, base CI prudente, TAP, **aucun orphelin** |

### Profils

| Profil | Exemples | Local | CI |
|---|---|---|---|
| RAPIDE | CSS, HTML, images, textes/traductions, `server/content/*/*.json`, `CLAUDE.md` | tests qui citent les fichiers | syntaxe + changelog + mêmes tests (suite complète la nuit) |
| STANDARD | `public/js/*.js`, module serveur non critique, outils | tests impactés + socle (`wallet-cents-113`, `save-revision`, `save-serialize`, `security`, `ranking-manual-blocks`, `antibot` ≈ 18 s) | suite complète répartie |
| CRITIQUE | auth, anti-triche/classement, monnaie/économie/inventaire/œufs/VIP, `db.js`, `index.js`, npm, CI, scripts de test/déploiement | **une** suite complète | suite complète répartie |

Rapports `.md` : aucun test. Doute (fichier inconnu, > 25 fichiers de code, test supprimé, module utilisé par du
code critique, aucun test ne couvre le code) → CRITIQUE.

## 4. Mesures après (mêmes conditions : même machine, même Node 22.23, même suite)

Mesures de ce ticket (profil CRITIQUE : il touche le pipeline lui-même) et essais STANDARD/RAPIDE :

| Étape | Avant (24–25/12) | Après (mesuré 25/12) |
|---|---|---|
| Suite complète locale | 12–16 min, **3 à 6 fois** par livraison | 13 min 37 s / 13 min 47 s, **1 fois** (CRITIQUE seulement) |
| Tests locaux STANDARD (ex. `public/js/village.js` + CSS, comme #136) | 3 suites complètes ≈ 44 min | **33 fichiers, 48–50 s** (289 tests) |
| Tests locaux RAPIDE (rapport, CSS, contenu) | 3 suites complètes | 0 à quelques fichiers, secondes |
| Même contenu déjà vert (develop, release, rapport `.md`) | suite complète rejouée | **preuve réutilisée : 0,2–1,3 s** |
| Contrôle « sans clé IA » | 1 suite complète de plus | inclus (HOME isolé systématique) |
| `npm run check` | 25 s | **1,2 s** |
| CI branche (suite complète) | 7 min 30 – 10 min, 1 job | **4 min 03 – 4 min 20 s**, 4 parts isolées ([run 51829527542](https://github.com/ReC82/Dig/actions/runs/51829527542)) |
| CI develop après merge (arbre identique) | 7–10 min, tout rejoué | **1 min 19 s**, « Verdict (CRITIQUE · preuve réutilisée c3a8754) » ([run 51829005994](https://github.com/ReC82/Dig/actions/runs/51829005994), [run 51831371474](https://github.com/ReC82/Dig/actions/runs/51831371474)) |
| CI main (même SHA que develop) | 7–10 min, tout rejoué | parts sautées, preuve citée ([run 51831682689](https://github.com/ReC82/Dig/actions/runs/51831682689)) |
| Suites complètes par livraison (local + CI) | 6 à 9 | STANDARD : 0 local + 1 CI ; CRITIQUE : 1 local + 1 CI ; RAPIDE : 0 (+ nuit) |

Temps technique estimé d'une livraison (hors codage, mesures ci-dessus + `npm ci` release 1 min 57 s + copie de
base ≈ 1 min + déploiement 2 s) : **RAPIDE ≈ 5 min, STANDARD ≈ 8–10 min** (CI 4 min en parallèle du merge),
**CRITIQUE ≈ 20 min** (dont 14 min de suite locale) — contre 45 à 75 min de suites mesurées avant.

Rejeu du classement sur les dernières intégrations réelles de develop : #136 Mes Diglings → STANDARD 35 fichiers
(≈ 50 s) ; #168 auto-activation → STANDARD 8 fichiers (≈ 21 s) ; rapports → RAPIDE 0 test ; #168 Givrelutin,
#48-J, #167, #165, #164, #166 → CRITIQUE (ils touchent `server/index.js`, `creatures.js`, un workflow…), donc une
seule suite complète au lieu de 4 locales + 3 CI. Ce classement prudent est voulu (« doute → CRITIQUE »).

## 5. Vérifications

- Tests du ticket : `node scripts/run-tests.js test/validation-par-risque-190.test.js test/test-tmp-hygiene-128.test.js` → 20/20.
- **Régression volontaire bloquée** : `public/js/village.js` modifié + assertion cassée dans
  `test/village-diglings-136.test.js` → `validate.js` profil STANDARD, 33 fichiers, **code 1, 288/289, « aucune
  preuve enregistrée »** ; modification de test retirée → 289/289 en 50 s, preuve enregistrée ; relance → « PREUVE
  RÉUTILISÉE … aucun test relancé » en 0,2 s.
- Rouge jamais transformé en vert : la suite complète du 25/12 18:04 (1 948/1 949, orphelin #43) n'a produit aucune preuve.
- Classement rejoué sur les 14 dernières intégrations de develop (§4).
- Non vérifié : comportement de la régression de nuit (premier run le 26/12 02:40 UTC) ; temps réel d'une
  prochaine session complète sous la nouvelle politique (à mesurer avec `session-timeline.js`).

## 6. Déploiement

- SHA déployé : **`ffe0524`** (develop, merge #190) — `main` avancé en avance rapide `956cc53 → ffe0524`.
- Tests : suite complète locale 1 950/1 950 (13 min 47 s, HOME isolé, preuve arbre `08eeaac0`) sur le contenu
  exact de la branche `797d922` ; develop `ffe0524` et release : **même arbre**, preuve réutilisée (citée) ; CI
  branche 797d922 [success](https://github.com/ReC82/Dig/actions/runs/51829527542) (4 parts), CI develop ffe0524
  [success](https://github.com/ReC82/Dig/actions/runs/51831371474) (preuve réutilisée 797d922).
- Copie de la base de production : serveur démarré sur la release (port 3122), `/health` ok, `/api/version` =
  `1.0.0+ffe0524`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques avant/après ; copie supprimée.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261225-194811-pre-deploy-ffe0524.sqlite` ; `deploy.sh` : santé et
  version OK (`npm ci` non nécessaire, lockfile inchangé).
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+ffe0524` ; journal
  sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement.

**Test à faire par le propriétaire (aucun test en jeu : rien ne change pour les joueurs)** :
1. GitHub → Actions → CI : les runs du 25/12 ~19:30–19:50 montrent « Plan de validation », « Contrôle rapide »,
   « Suite complète 1/4…4/4 » puis « Verdict (CRITIQUE) » ; sur develop/main : « Verdict (CRITIQUE · preuve
   réutilisée …) » en ~1 min 20 s, parts sautées.
2. Demain 26/12 après 03:40 Bruxelles : un run « schedule » complet sur develop (4 parts), vert ; aucun ticket
   « [P0][Auto] Régression complète de nuit » ouvert.
3. À la prochaine petite retouche (UI/contenu) : le rapport de la session doit citer « profil RAPIDE/STANDARD,
   n/258 fichiers, durée » et « preuve réutilisée » pour develop/release, sans 3 suites complètes.

Aucune donnée joueur, aucun schéma, aucun réglage, aucune infrastructure touchés ; le serveur de jeu est inchangé
(le déploiement redémarre le service comme tout déploiement ordinaire).

**Retour arrière** : `git revert` du merge #190 sur develop puis déploiement ordinaire ; à tout moment
`npm test` et `node scripts/validate.js --full` restent disponibles. Supprimer `~/.local/state/dig-tests/proofs/`
annule toutes les preuves (tout sera revalidé).

## 7. Choix techniques faits seul

1. **Suite complète CI pour STANDARD** (et pas seulement CRITIQUE) : elle est gratuite (dépôt public), hors AWS,
   isolée par runner et dure ~3 min répartie ; la machine partagée ne fait plus que des tests ciblés.
2. **CRITIQUE garde une suite complète locale** (une seule) en plus de la CI : la production tourne sur cette
   machine (modules natifs `better-sqlite3`/`sharp`, Node exact).
3. **Pas de parallélisme local** : ports fixes en collision, 2 vCPU partagés ; le parallélisme se fait par runners
   GitHub isolés (4 parts, durées mesurées).
4. **HOME isolé systématique** : couvre le contrôle « sans clé IA » de #111 en une seule exécution.
5. `server/index.js` est CRITIQUE (il câble toutes les routes) : beaucoup de tickets de jeu resteront CRITIQUE,
   mais avec **une** suite complète au lieu de 4 locales + 3 CI.
6. Le prompt installé de DIGORCH (`/opt/dig-orch/session_prompt.md`, root) dit encore « `npm test` complet » à
   develop et release ; `CLAUDE.md` (chargé par chaque session et prioritaire) précise que cette exigence s'exécute
   par `validate.js` avec preuve réutilisable. **Aucune opération propriétaire nécessaire** ; l'installation #101
   n'est ni modifiée ni contournée.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Facultatif : si tu veux que l'onglet *Branches* exige le check
« Verdict », c'est une règle de protection GitHub que seule ta session peut poser — non requis par ce ticket.)

## 9. Restes à réaliser / gains résiduels

- Fichiers lents : `season-rotation` (30 000 ticks minute par minute, CPU), `icon-studio` (71 s), `antibot-lot-c`
  (66 s) — optimisation sans affaiblir les assertions (horloge injectée, regroupement des démarrages serveur) dans
  un ticket dédié si le temps CRITIQUE local (~13–14 min) doit encore baisser.
- Ports fixes en collision (3193, 3196) : ports dynamiques si un jour on veut paralléliser localement.
- Mesurer la prochaine session réelle avec `node scripts/session-timeline.js <journal> ` et ajuster le classement
  (ex. modules serveur que l'expérience montre sûrs en STANDARD).

## 10. Rubriques obligatoires

- **Tests locaux** : `validate.js` CRITIQUE 1 950/1 950 (797d922, 13 min 47 s) ; régression volontaire bloquée (code 1) ; tests #190 10/10.
- **GitHub Actions** : branche 797d922 success (4 parts) ; develop ffe0524 success (preuve réutilisée 797d922) ; main ffe0524 : preuve réutilisée, parts sautées (run 51831682689).
- **Version servie** : `1.0.0+ffe0524` sur les deux domaines.
- **Changelog joueur** : aucun — changement purement technique (pipeline de tests/CI), ligne `Changelog-joueur: aucun (…)` dans les commits.
- **Onglet Bientôt** : aucune annonce — outillage interne, rien de visible pour les joueurs.
- **Drapeaux bêta** : aucun drapeau touché (audit #139 non nécessaire).
- **API IA** : aucun appel IA.
- **Recette UX** : sans objet (aucun écran modifié).

## 11. Nettoyage fin de ticket (#138)

**Nettoyage fin de ticket #190** : 2 élément(s) supprimé(s) (189.5 Mo) · libre 23.27 Go → 23.45 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-190-x5JAck (1.3 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-190 (188.2 Mo)
- arrêté (créé par cette session) : un serveur de test orphelin (port 3243) laissé par le premier lancement interrompu.
