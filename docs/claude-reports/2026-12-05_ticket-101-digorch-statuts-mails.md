# Ticket #101 — [P0][DIGORCH] Fin des fausses validations — déploiement auto, statut « déployé à tester », mails utiles sans doublons

Lien : https://github.com/ReC82/Dig/issues/101

> **24/12/2026, 17 h 45** : `check` corrigé après l'échec réel de l'opérateur à 16 h 04 (droits du dossier
> temporaire) — voir la section « Mise à jour du 24/12/2026 (soir) » en fin de rapport.
>
> **24/12/2026** : procédure unique #101 + #139 + #154 prête et testée hors ligne. Voir la dernière section et
> `docs/claude-reports/ticket-101/2026-12-24/README.md`. Il manque seulement une exécution par un opérateur.

## 1. État réel

**Bloqué — action du propriétaire : installer le correctif DIGORCH (une commande `sudo`).**
Le correctif est écrit, testé hors ligne (42 contrôles sur 42) et prêt dans
`docs/claude-reports/ticket-101/`. Il n'est **pas installé** : DIGORCH vit dans `/opt/dig-orch`
(fichiers de root, service systemd), et les règles de session interdisent de modifier
`/opt/dig-orch`, d'utiliser `sudo`, de redémarrer un service autre que `dig.service` via
`deploy.sh` et de modifier les labels « statut: … ». Un commentaire de ticket ne peut pas lever ces
interdits. Le jeu n'est pas modifié : rien à déployer, production inchangée (`1.0.0+677e0f8`).

Classement : **Bloquant MVP public : non** (outillage interne) — mais P0 pour la boîte mail.

## 2. Diagnostic (lecture seule du code en service, empreinte `1aeb6e0a…`)

| Constat | Preuve | Effet |
|---|---|---|
| Tout `WAITING_OWNER` s'appelle « Livré — en attente de validation » | `after_outcome()` : `kind = "Livré — en attente de validation"` ; 229 des 243 e-mails envoyés portent ce titre | Le propriétaire ne sait pas ce qu'on attend de lui |
| Texte d'état faux depuis le 30/10 | `LQ_WAITING_TEXT="intégré dans develop, en attente de validation (non déployé)"` ; description du label « livré dans develop, à valider (non déployé) » | Chaque mail dit « non déployé » même quand c'est en production (déjà signalé dans #23, jamais appliqué) |
| Aucun contrôle de la production | Le superviseur croit le rapport de session | Un rapport « livré » peut partir alors que la prod ne sert pas le code |
| Doublons par réécriture | Clé d'e-mail = `ticket:type:SHA develop` ; chaque commit de rapport change le SHA | #39, #48, #56 : 2 à 3 e-mails le même jour pour la même livraison |
| Un seul label pour tout | `WAITING_OWNER` mêle déployé à tester, décision métier, étude sans code | 35 tickets ouverts sous « en attente de validation » |
| Pas d'e-mail de prise en charge | aucun envoi au démarrage dans `run_session()` | Le mécanisme cité dans le ticket n'existe pas dans DIGORCH (ajouté, voir 3) |

## 3. Correctif livré (prêt à installer)

Dossier `docs/claude-reports/ticket-101/` :

| Fichier | Rôle |
|---|---|
| `lqorch.py.patch` | code du superviseur |
| `session_prompt.md.patch` | consignes des sessions (nouveaux champs, statuts, mails, commentaires) |
| `instance.env.patch` | labels, contrôle de livraison, liens jeu/admin, mail de prise en charge |
| `apply.sh` | installation par le propriétaire (`sudo`), avec sauvegarde et tests |
| `rollback.sh` | retour arrière (code et config, jamais la base d'état) |
| `run-offline-tests.sh`, `test_digorch_101.py` | tests hors ligne sur des copies |
| `queue-review-2026-12-05.json` | revue de la file actuelle (section 5), appliquée par `digorch relabel` |

Comportement après installation :

1. **Statuts et labels sans ambiguïté** (un seul label « statut: » à la fois) :
   - `statut: à faire` / `statut: en cours` : travail non livré.
   - `statut: déployé — à tester` (WAITING_OWNER) : **en production, vérifiable tout de suite** ; n'empêche aucune livraison et n'est pas une attente d'approbation de code.
   - `statut: bloqué — décision propriétaire` (BLOCKED/FAILED) : UNE décision, écrite dans le mail.
   - `statut: terminé — vérifié` (DONE) : rien à tester en jeu.
   - `statut: terminé — confirmé` : posé **par le propriétaire seul** ; le superviseur passe le ticket en DONE et ne pose jamais ce label.
   - L'ancien label `statut: en attente de validation` est encore lu (comme « déployé — à tester ») et retiré dès que le ticket change d'état.
2. **Contrôle de livraison** (`LQ_DEPLOY_GATE=1`) : un rapport « déployé » n'est accepté que si
   `https://dig.lodygames.com/api/version` **et** `https://dig.lodylands.com/api/version` servent le SHA
   annoncé (ou un de ses successeurs). Sinon : aucun mail de fin, ticket remis en file 30 min plus
   tard (ou BLOCKED si la session a posé une décision ; FAILED après 3 refus, avec un mail ⚠️).
3. **E-mails** :
   - Fin : `[Dig] ✅ Déployé — prêt à vérifier dans Dig — #N titre` : 3 à 5 lignes de résumé, **1 à 3 gestes** de test, version servie vérifiée, liens jeu / admin / ticket / rapport, « Rien à approuver : ni code, ni PR ».
   - `[Dig] ✅ Terminé — aucun test joueur nécessaire — #N…` pour un travail sans effet en jeu.
   - `[Dig] ⚠️ Action nécessaire : <la décision> — #N…` : décision, pourquoi, options, déjà fait.
   - `[Dig] 🔧 Pris en charge — #N…` : une fois par cycle de travail réel (nouveau ticket ou reprise après votre réponse), jamais pour une simple relance technique.
   - **Anti-doublon** : un mail de fin par ticket + lot + version servie. Réécriture d'un commentaire, nouvelle session sans changement, redéploiement du même SHA, redémarrage de DIGORCH : aucun nouveau mail. Une décision reformulée à l'identique : aucun nouveau mail.
   - E-mails de saison #94 et alertes du jeu : non concernés (envoyés par le jeu, pas par DIGORCH).
4. **Sessions** : le rapport de fin gagne `delivery`, `deployed_sha`, `lot`, `owner_test` (≤ 3 gestes), `owner_action` ; un travail intégré non déployé n'a plus le droit d'être WAITING_OWNER ; les rapports et commentaires n'écrivent plus « en attente de validation ».
5. **Lots distincts** : `lot` sépare les sous-livrables d'un même ticket (#39, #48, #81…) : un mail par lot livré, la suite non livrée affichée à part (« Reste dans ce ticket »).
6. `digorch status` : « Déployés — à tester dans le jeu (aucune approbation de code attendue) » avec la version servie, « Bloqués — décision propriétaire nécessaire ».
7. `digorch relabel FICHIER [--apply]` : applique une revue de file (statut + label), simulation par défaut, **aucun e-mail, aucune clôture**.

## 4. Branche, SHA, procédure de test

- Branche : `feature/101-digorch-statuts-mails` (commit `77dd60d`) ; SHA sur `develop` : `81105fd`
  (`npm test` complet sur ce SHA : 1177/1177, aucun fichier du jeu modifié).
- Tests hors ligne (aucun e-mail, aucun label réel, copies dans `/tmp`) :
  `bash docs/claude-reports/ticket-101/run-offline-tests.sh` → 34/34 contrôles #101 + 8/8 #23.
- Scénarios couverts (point 8 du ticket) : session → tests verts → déploiement vérifié (1 mail ✅,
  label unique) ; travail intégré mais non servi (refusé, aucun mail, label « à faire ») ; rapport
  sans SHA ; refus répétés → FAILED + 1 mail ⚠️ ; déploiement échoué + décision → BLOCKED + 1 mail
  ⚠️ ; même décision reformulée → aucun doublon ; nouvelle décision → 1 mail ; nouveau commentaire
  après livraison → aucun 2e mail de fin ; redéploiement du même SHA → aucun mail ; redémarrage du
  superviseur → aucun renvoi ; nouveau lot → 1 mail ; DONE sans déploiement → mail ✅ Terminé ;
  DONE « déployé » non servi → refusé ; ancien label lu ; label « confirmé » → DONE ; relabel
  simulé puis appliqué sans mail ; clés de notification uniques ; non-régression #23 (dédup
  concurrente, réessai SMTP, reprise après arrêt brutal).
- Aussi vérifié : `digorch status` du code corrigé sur la vraie base d'état, en lecture seule, avant
  migration (colonnes absentes gérées) ; l'ancienne base d'état est migrée par simple ajout de
  colonnes.

## 5. Revue de la file : 35 tickets étiquetés « en attente de validation » + 8 autres en attente dans DIGORCH

Aucune clôture. Le fichier `queue-review-2026-12-05.json` applique ce tableau (statut + label).
Les recettes déjà validées sont conservées (mémoire des validations : #25-G, #59-I, #77 A–D,
#84-A..E, #92-A/B, #50-J/K…).

**(a) Déployé — à vérifier dans le jeu (rien à approuver)**

| # | Lot | Version prod (SHA) | Action |
|---|---|---|---|
| 99 | parrainage bêta | 677e0f8 | Profil → 🤝 Inviter des amis : lien affiché |
| 98 | pause promotions S49 | f7090c6 | lundi 07/12 après 01:00 : 0 promotion S49 |
| 96 | invitation « Installer Dig » | 433b9ba | smartphone, après 30 blocs |
| 95 | transfert invité → compte | c12e6a1 | jouer en invité puis s'inscrire |
| 94 | e-mails de saison | 109efaa | e-mails fin S49 / début S50 le 07/12 |
| 92 | signatures d'extensions | 40ca9fb | #92-A/B déjà validés → peut être fermé |
| 91 | autoclickers lot 1 | fabf0ce | lot 2 après la compétition (13/12) |
| 81 | bonus souvenirs + pioche économe | 0acfbdd | questions non bloquantes |
| 77 | PV réels (shadow) | 87e54b0 | A–D validés → peut être fermé ; enforce = décision séparée |
| 76 | aide à la correction admin | 63c84ee | — |
| 66 | visuels des six coffres | e8c345a | — |
| 65 | images IA des souvenirs | 7a5eb04 | — |
| 64 | effets des reliques (#64-D) | 104ab86 | — |
| 50 | Discord (#50-J/K validés) | 3b782db | peut être fermé |
| 48 | auto-publication hebdo | 730b549 | reste : packs 2027-W01+ |
| 25 | anti-bot #25-G validé | 611cf30 | peut être fermé ; lot D après lancement |
| 93 | doubles des souvenirs | a6335db | échanges = chantier séparé, OFF |
| 71 | 10 000 charges | 883ce2d | décision ouverte : recharges |
| 39 | raretés visibles S49 | 644b281 | décision ouverte : D1 |
| 56 | raretés événement + Noël | a9e7b5e | décision ouverte : budget 2027 |
| 19 | min. 3 joueurs par ligue | 7b2ea8f | paquet ligues après lancement |

**(b) Travail restant sans décision → remis en file**

| # | Prochain élément |
|---|---|
| 84 | intégrer et déployer `4648133` (4 textes FR des coffres, réversible) — règle §5 du ticket |

**(c) Décision métier obligatoire (une par ticket)**

| # | Décision | Classement |
|---|---|---|
| 88 / 49 | barème des coffres / économie à publier (reco S) | Bloquant MVP |
| 43 | fournisseur SMTP du jeu + DNS d'envoi (reco Brevo UE) | Bloquant MVP (mot de passe oublié) |
| 75 | masquer « Réinitialiser la partie » pendant la bêta (reco oui) | Bloquant MVP |
| 74 | cadence max de frappe 10/12/15 (reco 12) | Après lancement |
| 37 | gemmes « chance × quantité » (reco oui) | Après lancement |
| 34 | premier article réel de la boutique | Après lancement |
| 30 | délai entre deux gains 0/4 saisons | Après lancement |
| 27 | vérif. juridique avant lots réels (lots OFF) | Après lancement |
| 45 | régie pub externe (reco rester OFF) | Après lancement |
| 59 | activer l'italien (reco oui) | Après lancement |
| 67 | garder/retirer 5 pictogrammes appliqués le 10/11 | Après lancement |
| 68 | barème bonus « trois missions » | Après lancement |
| 85 | fragments contre argent : scénario 2 (reco) | Après lancement |
| 36 | installer en sudo l'envoi S3 | Après lancement |
| 52, 53, 54, 55, 58, 82 | études : décisions produit | Après lancement |

## 6. Déploiement

**Aucun déploiement du jeu** : aucun fichier du jeu n'est modifié. Production inchangée
(`1.0.0+677e0f8`).

**Action du propriétaire (5 min, une fois) :**

```
cd /home/ubuntu/dig-worktrees/develop && git pull --ff-only     # ou tout clone à jour de develop
sudo bash docs/claude-reports/ticket-101/apply.sh
digorch relabel docs/claude-reports/ticket-101/queue-review-2026-12-05.json          # simulation
digorch relabel docs/claude-reports/ticket-101/queue-review-2026-12-05.json --apply  # application
```

`apply.sh` contrôle les empreintes du code en service, sauvegarde `/opt/dig-orch` et la base d'état
dans `~/backups/dig-orch/config-<date>-pre-101/`, relance les tests hors ligne, met DIGORCH en pause,
**attend la fin de la session en cours** (aucune session coupée), installe, redémarre
`dig-orch` (seul moyen de relire `instance.env`), reprend, puis crée les quatre nouveaux labels.
Retour arrière : `sudo bash docs/claude-reports/ticket-101/rollback.sh <dossier de sauvegarde>`.

**Vérification attendue (rien à approuver dans le code) :**
1. `digorch status` : la rubrique s'appelle « Déployés — à tester dans le jeu ».
2. Sur GitHub, après `relabel --apply` : plus aucun ticket « en attente de validation » ; #99, #98…
   en « déployé — à tester », #88, #49, #43… en « bloqué — décision propriétaire ».
3. Prochaine livraison : un seul mail « ✅ Déployé — prêt à vérifier dans Dig » avec 1 à 3 gestes.

## 7. Choix techniques faits seul

- Livrer un correctif prêt à installer plutôt que l'appliquer : `/opt/dig-orch`, `sudo`, systemd
  et labels sont hors des droits des sessions (règle non modifiable par un commentaire).
- Vérifier la prod sur les **deux** domaines et accepter un SHA successeur (déploiement ultérieur
  d'un autre ticket) via `git merge-base --is-ancestor` en lecture seule.
- Clé anti-doublon = ticket + lot + **SHA servi** (et non le SHA de `develop`, qui change à chaque
  commit de rapport) ; pour une décision : texte normalisé (espaces, casse).
- Un rapport « livré » non servi est remis en file plutôt que transformé en « bloqué » : ce n'est
  pas une décision métier.
- Mail de prise en charge activé, une fois par cycle, car le propriétaire demande de le conserver.
- Revue de file : statuts proposés à partir des rapports enregistrés ; le propriétaire voit la
  simulation avant `--apply`.

## 8. Décision demandée au propriétaire

1. **Installer le correctif DIGORCH** (`sudo bash …/apply.sh`, puis `digorch relabel … --apply`) ?
   Pourquoi c'est obligatoire : les sessions n'ont pas le droit de modifier `/opt/dig-orch`.
   Options : (a) installer maintenant (recommandé) ; (b) autoriser par écrit, dans la directive
   des sessions (pas par un commentaire), une session à l'installer. Risque : faible (sauvegarde +
   retour arrière, base d'état seulement complétée).

## 9. Reste à faire

- Installation (ci-dessus). Ensuite, les prochains rapports suivront le nouveau format.
- Après lancement : synchronisation et e-mails pendant une session longue (anomalie 2 de #23) ;
  regroupement des notifications mineures en un résumé quotidien si le volume reste trop élevé.

---

## Mise à jour du 06/12/2026 — e-mail « 🔧 Travail démarré » conforme aux critères du propriétaire

Suite au commentaire du propriétaire du 06/12 (https://github.com/ReC82/Dig/issues/101#issuecomment-7459433737).

### 1. État réel

**Bloqué — installation par un opérateur autorisé, hors session.** Le correctif est mis à jour et
testé hors ligne, mais **toujours pas installé** : `/opt/dig-orch/lqorch.py` est inchangé (empreinte
`1aeb6e0a…`, fichier du 30/10). Aucun e-mail « Travail démarré » n'est donc envoyé aujourd'hui.
Le jeu n'est pas modifié : rien à déployer (production `1.0.0+20de8eb`, inchangée par cette session).
Classement : **Après lancement** pour le jeu ; P0 pour le suivi du propriétaire.

### 2. Ce qui change dans le correctif (`ticket-101/lqorch.py.patch`, `test_digorch_101.py`)

L'e-mail de prise en charge existait déjà dans le correctif (« 🔧 Pris en charge »), mais il ne
remplissait pas tous les critères. Il est corrigé :

| Critère du propriétaire | Avant (05/12) | Maintenant |
| --- | --- | --- |
| Objet « 🔧 DIG #N — Travail démarré » | « 🔧 Pris en charge — #N » | `[Dig] 🔧 DIG #N — Travail démarré — <titre> · lot <id>` |
| Envoyé seulement si la session est **réellement** lancée | envoyé avant le lancement | envoyé juste après le lancement effectif du processus Claude (après `Popen`) ; échec de lancement = aucun e-mail |
| Numéro, titre, priorité, heure de Bruxelles, lien, résumé 1–2 phrases, état « En cours » | titre + lien seulement | tout est présent ; résumé tiré du texte du ticket (2 phrases, sans Markdown) ou, pour une reprise, le lien du commentaire du propriétaire ; aucun délai estimé ; aucun appel d'IA |
| Un seul e-mail par ticket + lot ; relance interne, commit de rapport, synchronisation : pas de doublon | clé par cycle | clé `ticket:start:lot` ; une relance technique du même cycle garde le même lot ; redémarrage du superviseur : aucun renvoi |
| Nouveau lot = nouvelle prise en charge clairement identifiée | cycle sans identifiant visible | identifiant de lot lisible (`112-0612-1605` = ticket-jour/mois-heure de Bruxelles, suffixe `-2` si collision) |
| Même identité de lot dans les e-mails de début et de fin | non | les e-mails ✅ Déployé / ✅ Terminé / ⚠️ Action nécessaire portent `· lot <id>` dans l'objet et « Lot de travail : <id> » dans le texte |
| Pas d'e-mails rétroactifs | — | aucun envoi à l'installation : uniquement au prochain lancement réel de session |
| Ticket en file sans travail actif : état exact dans `digorch status` | existait | inchangé (aucun e-mail « travail actif » fabriqué) |
| Même SMTP, aucun nouveau service ni secret | oui | oui (fichier SMTP de PlugAdmin, lu sur place) |

Exemple réel produit par le code corrigé (faux SMTP) :

```
Objet : [Dig] 🔧 DIG #112 — Travail démarré — [P0][S50] « L'Or des Premiers Nobel » — préparer 7 objets · lot 112-0612-1605

🔧 Travail démarré — DIG #112
Ticket : #112 — [P0][S50] « L'Or des Premiers Nobel » — préparer 7 objets
Priorité : P0
Démarré le : 06/12/2026 à 16:05 (heure de Bruxelles)
Lot de travail : 112-0612-1605 (le prochain e-mail de ce ticket portera le même identifiant)
État : En cours

Tâche :
  <deux premières phrases du ticket>

Prochain e-mail : seulement quand le résultat est vérifié (déployé et servi en production,
ou terminé sans déploiement), ou si une décision de votre part est nécessaire.
Suivi en direct : digorch status.

Ticket : https://github.com/ReC82/Dig/issues/112
```

### 3. Tests (hors ligne, copies, faux SMTP, faux GitHub)

- `bash docs/claude-reports/ticket-101/run-offline-tests.sh` : patchs appliqués proprement sur une
  copie de `/opt/dig-orch` (empreintes d'origine inchangées) ; **#101 : 44/44** (34 précédents +
  10 nouveaux : objet, contenu, absence de délai estimé, même lot début/fin, début avant fin, relance
  interne sans doublon, session non lancée sans e-mail, ordre Popen → e-mail, résumé propre,
  résumé de reprise) ; **non-régression #23 : 8/8**.
- `status` du code corrigé sur une **copie** de la base d'état réelle : OK.
- Pas de `npm test` : aucun fichier du jeu modifié.

### 4. Ce qui reste à faire (hors session)

1. **Installation par un opérateur autorisé** (le propriétaire, dans un terminal, pas une session
   Claude) : `git -C /home/ubuntu/dig-worktrees/develop pull --ff-only`, puis
   `sudo bash /home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/apply.sh`
   (contrôle des empreintes, sauvegarde, tests hors ligne, pause, attente de la fin de session,
   installation, redémarrage de `dig-orch`, reprise, labels). Retour arrière :
   `sudo bash …/rollback.sh <dossier de sauvegarde affiché>`.
2. Puis `digorch relabel …/queue-review-2026-12-05.json` (simulation) et `--apply`.
3. **Recette du propriétaire** : à la session suivante, recevoir « 🔧 DIG #N — Travail démarré »
   pendant que `digorch status` montre la session en cours, puis l'e-mail de fin avec le même
   `lot`. Vérifier qu'une relance ne renvoie rien.

Décision demandée : la même qu'au 05/12 (installer via `apply.sh`, hors session). Recommandation :
oui, maintenant.

## Mise à jour du 06/12/2026 (17 h) — recherche d'une voie d'installation administrateur indépendante

**Ticket** : #101 — https://github.com/ReC82/Dig/issues/101 (lié : #105).
**État réel : Bloqué** — correctif prêt sur `develop` (dossier `docs/claude-reports/ticket-101/`,
inchangé depuis `b70aa0e`), **toujours NON installé**. Jeu non modifié.

Accusé de réception : le consentement du propriétaire à une installation ponctuelle et ciblée de #101
(commentaires du 06/12 sur #101 et #105) est bien noté ; il n'est **pas** redemandé ici.

### Ce qui a été vérifié (lecture seule, aucune commande sudo, rien modifié dans /opt ni systemd)

| Voie possible hors session Claude | Constat |
|---|---|
| Unité `.path` / timer / service de maintenance propre à DIGORCH | **Aucune**. Unités Dig : `dig`, `dig-backup(.timer)`, `dig-orch`, `dig-orch-console`. Les unités `.path` existantes (`factflip-restart`, `lodygames-web-switch`, `yakkatools-switch`) appartiennent à d'autres projets : hors périmètre, non utilisées. |
| Crontab ubuntu / `/etc/cron.d` | Aucune tâche Dig/DIGORCH. |
| Runner GitHub Actions auto-hébergé | `actions/runners` = 0 ; `ci.yml` n'utilise ni runner local, ni sudo, ni `/opt`. |
| Fonction de DIGORCH lui-même | `lqorch.py` n'a qu'un `reload` (relit le code **déjà installé**) : aucune commande d'installation, aucun crochet pré/post-session. `dig-orch.service` tourne en `User=ubuntu`, sans droit d'écrire `/opt/dig-orch` (root). |
| Outil d'administration (Ansible, etc.) | Aucun processus de ce type. |

Le correctif reste installable tel quel : empreintes en service inchangées (`lqorch.py`
`1aeb6e0a…`, `session_prompt.md` `bb4fda1a…`), donc les contrôles d'`apply.sh` passeront.

### Restriction résiduelle exacte

Le compte ubuntu peut techniquement utiliser `sudo -n` (rapport #105), mais la directive en service
`/opt/dig-orch/session_prompt.md` interdit aux sessions de toucher à `/opt/dig-orch` et aux unités
systemd ; un commentaire GitHub ne la modifie pas (le propriétaire le confirme). De plus `apply.sh`
attend la fin de la session Claude en cours : lancé depuis une session, il s'attendrait lui-même.
**Aucune voie autorisée et indépendante n'existe aujourd'hui** : rien n'a été installé, aucun e-mail
de test envoyé, aucun label modifié.

### Voie de déblocage (une seule action, sans SSH personnel si un autre accès existe)

Une personne ou un mécanisme ayant autorité sur le serveur (console AWS « EC2 Instance Connect » /
« Session Manager » dans le navigateur si activée, ou tout terminal administrateur) lance, **hors
session Claude** :

```
git -C /home/ubuntu/dig-worktrees/develop pull --ff-only
sudo bash /home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/apply.sh
```

Le script sauvegarde, teste hors ligne, met DIGORCH en pause, attend la fin de la session en cours,
installe, redémarre `dig-orch` et revient seul en arrière en cas d'échec (`rollback.sh` fourni).
Alternative pérenne (#105, point 3) : une règle sudoers **restreinte à cette seule commande** et une
modification de la directive l'autorisant, posées par l'administrateur.

**À ne pas faire** : `digorch relabel …/queue-review-2026-12-05.json --apply`. Cet inventaire du 05/12
est **périmé** (le propriétaire l'a signalé) ; `apply.sh` ne l'applique pas (il l'affiche seulement en
suggestion). Après l'installation, la prochaine session #101 le recalculera sur l'état réel et ne
fera qu'une simulation.

### Recette après installation
1. `digorch status` : service actif, code installé = patché.
2. À la session suivante : **un seul** e-mail « [Dig] 🔧 DIG #N — Travail démarré — … · lot … »,
   puis un e-mail de fin portant le même lot ; aucun e-mail rétroactif.

**Classement** : Après lancement (outillage interne, n'affecte pas le jeu).
**Changelog joueur** : aucun (outillage interne DIGORCH).

---

## Mise à jour du 06/12/2026, 18 h 40 : feu vert renouvelé par le propriétaire (commentaire de 17 h 10)

**État réel : bloqué. Installation non effectuée : il faut une directive d'un opérateur extérieur à la session.**

Le feu vert du propriétaire est noté comme **définitif**. Il couvre la sauvegarde, `apply.sh`, le
redémarrage contrôlé, la mise à jour des labels après un audit actualisé, l'e-mail « 🔧 Travail
démarré » et un e-mail de fin unique. Il ne sera pas redemandé. Le SMTP n'est pas en cause : les
e-mails partent déjà, il ne reste qu'à activer celui du début de session.

### Nouvelle vérification (lecture seule, 06/12 18 h 37)
- Directive en service : `/opt/dig-orch/session_prompt.md` n'a pas changé (md5 `bb4fda1a…`, modifiée
  le 30/10). Elle interdit toujours aux sessions de toucher à `/opt/dig-orch` et aux unités systemd.
  `lqorch.py` est lui aussi inchangé (`1aeb6e0a…`). Les contrôles d'`apply.sh` passeront donc toujours.
- Aucune voie administrateur extérieure à la session : pas de timer ni de cron pour DIGORCH (seuls
  des timers d'autres projets, `dig-backup` et certbot), pas de crontab ubuntu, 0 runner GitHub
  auto-hébergé.
- `amazon-ssm-agent` (snap) est **actif** sur l'instance : **Session Manager** reste donc la voie
  sans SSH à privilégier (détails dans le rapport #105, § 2).
- `apply.sh` attend toujours la fin de la session Claude en cours (étape 4/7). Lancé depuis une
  session, il s'attendrait lui-même. Il n'a donc pas été lancé.

Conformément à la consigne du propriétaire, **rien n'a été installé**. Aucun e-mail de test n'a été
envoyé, aucun label modifié, aucune règle `NOPASSWD:ALL` ajoutée. L'inventaire
`queue-review-2026-12-05.json` (périmé) n'a pas été appliqué.

### Méthode viable sans SSH (une seule fois, environ 5 minutes)
1. Console AWS → EC2 → l'instance du serveur → **Se connecter** → onglet **Session Manager** (ou
   **EC2 Instance Connect** si Session Manager n'est pas proposé, ce qui arrive si l'instance n'a
   pas de rôle IAM SSM).
2. Dans le terminal du navigateur :
   ```
   sudo -iu ubuntu git -C /home/ubuntu/dig-worktrees/develop pull --ff-only
   sudo bash /home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/apply.sh
   ```
3. Garder l'onglet ouvert jusqu'à « 7/7 ». Le script attend au plus 2 h 10 la fin de la session en
   cours, puis installe, redémarre `dig-orch` et revient seul en arrière en cas d'échec.

### Recette (inchangée)
`digorch status` doit montrer le code patché. À la session suivante, il doit partir **un seul**
e-mail « [Dig] 🔧 DIG #N — Travail démarré — … · lot … », puis un e-mail de fin portant le même lot.
Tant que ce n'est pas constaté, #101 n'est ni installé ni actif.

Classement : Après lancement (outillage interne). Changelog joueur : aucun (outillage interne DIGORCH).

## Mise à jour du 24/12/2026 — procédure unique #101 + #139 + #154 (audit préparatoire demandé le 24/12 à 14 h 03)

**État réel : bloqué (technique) : il faut une exécution par un opérateur extérieur.** La procédure est prête, testée hors
ligne et intégrée dans `develop`. **Rien n'a été lancé** sur `/opt/dig-orch`, systemd, sudoers ni sur les autres
projets. Le feu vert du 06/12 n'est pas redemandé. Le jeu n'est pas modifié.

### 1. État actuel relevé en lecture seule (24/12, 15 h 20 Bruxelles)
- Empreintes en service, inchangées depuis le 30/10 : `lqorch.py` `1aeb6e0a…`, `session_prompt.md` `bb4fda1a…`,
  `instance.env` `8455cdb4…`. Fichiers root (`755` / `644` / `644`). La consigne contient toujours « images
  payantes hors du cadre #22 » : l'alignement #154 n'est pas fait.
- `dig-orch` est actif depuis le 24/12 06:54, en mode RUNNING. La seule session en cours est celle-ci (#101). L'agent
  SSM (snap) est actif : Session Manager reste la voie sans SSH. Personne n'a lancé l'ancien script #139 (aucun
  `.bak-139-*`, pas de `LQ_HOLD_LABELS`).
- Labels GitHub : la taxonomie #101 est absente (`déployé — à tester`, `bloqué — décision propriétaire`,
  `terminé — vérifié`/`confirmé`). Les labels présents sont `statut: suspendu`, `abandonné`, `backlog:concept`, etc.
- File DIGORCH : 66 WAITING_OWNER, 2 BLOCKED (#36, #105), 8 READY, 12 SUSPENDED, 68 DONE, 1 RUNNING (#101).

### 2. Audit des scripts existants : les divergences relevées par le propriétaire sont confirmées
| # | Constat | Conséquence | Corrigé par |
|---|---|---|---|
| A1 | `apply.sh` : `set -euo pipefail` sans aucun `trap`. Le rapport parlait à tort d'un « retour arrière automatique » | Une erreur après l'étape 5 laissait le nouveau code installé, sans restauration ; Ctrl-C ou un onglet fermé pendant l'attente laissait DIGORCH en pause | piège EXIT unique, restauration vérifiée |
| A2 | `digorch resume` lancé sans condition | Un DIGORCH déjà en pause (ou STOP) avant l'installation était relancé | mode d'avant mémorisé puis remis |
| A3 | `resume` placé **avant** `systemctl is-active`, aucun contrôle du code chargé | Un superviseur en panne avec le nouveau code pouvait être déclaré « installé » | contrôle de `supervisor_version`, du pid, de `NRestarts` et de la stabilité sur 10 s, sinon retour arrière |
| A4 | Attente fondée sur `ended_at is null` | Une ligne de session orpheline faisait attendre 2 h 10 pour rien | contrôle du processus vivant et 2 relevés vides de suite |
| A5 | Lancé depuis une session Claude, le script s'attend lui-même | Interblocage | refus si le cgroup `dig-orch.service` ou `CLAUDECODE` est présent |
| A6 | `instance.env` non contrôlé par empreinte, écriture non atomique, modes imposés | Une configuration modifiée entre-temps pouvait être écrasée | 3 empreintes contrôlées avant tout changement puis de nouveau juste avant l'écriture ; écriture atomique avec le mode et le propriétaire d'origine |
| A7 | `gh label create --force` | Écrasait couleur et description de labels existants | seuls les labels manquants sont créés |
| A8 | Patch #139 sur le code #101 : il ne s'applique qu'avec un **fuzz 2** (décalage de 22 lignes). De plus, `apply-hold-labels.sh` change les empreintes et demande un 2ᵉ redémarrage | #139 lancé avant #101 bloque #101. #101 lancé seul reprend avant #139 | patch rebasé `-F0` ; une seule installation et **un seul** redémarrage, effectué en pause |
| A9 | `digorch relabel` réécrivait `gh_since` à l'heure courante | Un commentaire du propriétaire posté juste avant la revue (pas encore synchronisé) était **ignoré** | `gh_since` laissé inchangé (patch du 24/12) |
| A10 | Test #101 « aucun Travail démarré renvoyé » instable : il supposait 2 horodatages dans la même seconde, échec ≈ 1 fois sur 6 | L'installation pouvait s'arrêter sans raison | test déterministe : 20 passages sur 20 |
| A11 | Le test #23 appelait le vrai `gh api` (lecture d'un ticket) | Les tests n'étaient pas réellement hors ligne | faux `gh` qui refuse tout appel |
| A12 | Inventaire du 05/12 figé | Il aurait réappliqué des états périmés | fichier renommé `…PERIME-ne-pas-appliquer.json` ; revue recalculée au moment de l'installation, montrée en simulation seulement |

### 3. Livrable : `docs/claude-reports/ticket-101/2026-12-24/`
- `digorch-install.sh` : `check` (lecture seule), `install`, `rollback DOSSIER`, `labels`, `review`. Déroulé en
  9 étapes, voir le `README.md` du dossier.
- `lqorch.py.2026-12-24.patch` (#139 rebasé + correctif A9), `instance.env.139.patch` (`LQ_HOLD_LABELS` + label
  FAILED → « statut: bloqué — technique »), `session_prompt.md.154.patch` (cadre IA #154 : crédits disponibles,
  **jamais** d'achat de crédit, de recharge automatique ni de changement d'abonnement ; DA pierre C et `legacy`
  conservés ; renvoi à la politique bêta #139). Ces patchs s'ajoutent aux patchs #101 du 05–06/12, inchangés.
- Empreintes finales attendues : `lqorch.py` `c342a738…`, `session_prompt.md` `093037c6…`, `instance.env` `69db72af…`.
- `run-code-tests.sh` + `test_combined.py` (20 contrôles : #139 SUSPENDED malgré `agent:auto`/P0, jamais choisi,
  pas réveillé par un commentaire, aucun e-mail, retour READY après retrait du label ; `relabel` sans e-mail et sans
  perte de commentaire ; consigne #154). `test-install.sh` : banc d'essai de l'installateur.
- `build-queue-review.py` : revue de file recalculée depuis l'état réel, en lecture seule. Un WAITING_OWNER n'est
  repris que si son SHA est réellement servi (ancêtre de `/api/version`, ou en avance seulement par `docs/`).
  `queue-review-simulation-2026-12-24.json` en est le résultat d'aujourd'hui.
- `apply.sh`, `rollback.sh` (#101) et `ticket-139/apply-hold-labels.sh` sont **neutralisés** : ils s'arrêtent tout
  de suite (code 2) et renvoient vers la nouvelle procédure.

### 4. Preuves hors ligne (aucun root, aucun e-mail, aucun label réel, rien sous `/opt`)
- Code combiné : `run-code-tests.sh` donne **3 séries sur 3** (44 contrôles #101 + 8 contrôles #23 + 20 contrôles combinés). Contre-épreuve : le
  même test lancé sur le code #101 seul donne **6 échecs** (#139 absent, A9), donc le test distingue bien les deux.
- Installateur : `test-install.sh` sur un faux `/opt/dig-orch` (copie des 3 fichiers réels), avec de faux `systemctl`,
  `digorch` et `gh` : **41 contrôles OK, 0 échec** (sortie complète : `2026-12-24/test-install-result-2026-12-24.txt`). Scénarios couverts : succès avec une session vivante puis
  terminée et une ligne orpheline ; relance (« déjà installé », aucun redémarrage) ; rollback, puis rollback relancé ;
  empreinte inattendue ; « #139 seul » ; délai dépassé ; mode PAUSED conservé ; modification concurrente pendant
  l'attente ; pannes `fail`/`term` à l'écriture, au redémarrage, à la vérification et pendant l'attente ; superviseur
  en panne avec le nouveau code ; refus depuis `dig-orch.service` ou avec `CLAUDECODE` ; GitHub indisponible ;
  service arrêté avant l'installation.
- Revue de file en simulation (copie de `state.db`, code final, `LQ_GH_SYNC=0`) : version servie `1.0.0+2bc0862` →
  **66 WAITING_OWNER, tous réellement servis** → « statut: déployé — à tester » ; 2 BLOCKED (#36, #105) →
  « statut: bloqué — décision propriétaire » ; **0 à revoir**. READY, RUNNING, SUSPENDED et DONE ne sont pas touchés.
  Rien n'a été appliqué.

### 5. Commande pour l'opérateur (une fois, hors session Claude)
Console AWS → EC2 → l'instance → **Se connecter** → **Session Manager** :
```
sudo -iu ubuntu git -C /home/ubuntu/dig-worktrees/develop pull --ff-only
S=/home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh
sudo bash $S check                                   # lecture seule, doit finir par « Prêt »
sudo systemd-run --unit=digorch-install-101 --collect bash $S install
journalctl -fu digorch-install-101                   # jusqu'à « Installé. Sauvegarde : … »
```
Ensuite, relire le plan affiché, puis `digorch relabel <plan> --apply`. Retour arrière :
`sudo bash $S rollback <sauvegarde>`.
**Recette** : `digorch status` montre le nouveau code. La session suivante envoie **un** e-mail « 🔧 Travail démarré … ·
lot … » puis un e-mail de fin avec le même lot. Un ticket `backlog:concept` passe en SUSPENDED en 10 min au plus.

### 6. Choix techniques faits seul
- Une seule installation avec un seul redémarrage, plutôt que trois scripts : c'est la seule façon d'éviter les
  empreintes invalidées et une reprise entre deux correctifs.
- Code final vérifié par empreintes **exactes**. Une autre version (même légitime) arrête l'installation au lieu
  d'être fusionnée : on n'écrase jamais rien.
- FAILED devient « bloqué — technique » : un échec répété est un problème technique, pas une décision du
  propriétaire. Réglage seulement dans `instance.env`, réversible.
- `state.db` n'est jamais restaurée au retour arrière : les colonnes ajoutées sont ignorées par l'ancien code, et la
  copie est dans la sauvegarde.
- `systemd-run` est recommandé pour qu'une déconnexion de Session Manager n'interrompe pas une attente qui peut durer
  jusqu'à 2 h 20. Sans lui, une interruption provoque seulement le retour arrière.

### 7. Décisions demandées
Aucune décision métier. Il manque seulement l'exécution, par un opérateur, des commandes du § 5.

Classement : Après lancement (outillage interne). Changelog joueur : aucun (outillage DIGORCH, rien de visible en
jeu). Bientôt : aucune annonce (pas une fonctionnalité de jeu). API IA : aucun appel. Recette UX : sans objet.
#105 et #139 restent bloqués tant que l'installation n'a pas eu lieu.

## Mise à jour du 24/12/2026 (soir) — `check` corrigé après la recette opérateur de 16 h 04

**Ticket** : #101 — https://github.com/ReC82/Dig/issues/101 (commentaire du propriétaire du 24/12 à 16 h 06).

### État réel

**Intégré dans `develop` (0ecbe23), rien installé.** Le correctif concerne uniquement l'installateur
(`docs/` et CI), pas le jeu : aucun déploiement du jeu nécessaire, version servie inchangée. L'installation
reste une action de l'opérateur hors session Claude (autorisation du 06/12 acquise, non redemandée).

### Cause (confirmée)

`check`/`install` préparaient le code dans `$W` (`mktemp -d` en root), faisaient `chmod -R a+rX "$W"` puis
lançaient les tests en `ubuntu` avec `TMPDIR="$W"`. `ubuntu` pouvait lire mais pas écrire : `mktemp` refusé
(« Permission denied »), et l'import de `lqorch.py` doit aussi écrire `__pycache__` à côté du code. Le banc hors
ligne (`TEST_MODE=1`) tournait sous un seul UID et ne pouvait pas le voir.

### Correctif (`docs/claude-reports/ticket-101/2026-12-24/`)

- **Préparation root privée** `/tmp/dig-session-101-install-…` : root, **700**, jamais rendue lisible (plus de
  `chmod a+rX`) ; exactement les 3 fichiers, en 600 ; compilation de contrôle **sans écriture** ;
  `check_stage` vérifie propriétaire, mode, contenu exact et empreintes finales **après la préparation, après les
  tests et juste avant l'écriture** (étape 6, fichier par fichier).
- **Zone de test séparée** `/tmp/dig-session-101-tests-…` : créée et remplie par root avec des **copies**, puis
  `chown -R -P ubuntu:ubuntu` (aucun lien ne peut être suivi), **700/600**, `TMPDIR` = `zone/tmp`, dossier
  courant dans la zone. Jamais utilisée pour l'installation ; supprimée après les tests et dans le piège EXIT.
- `run-code-tests.sh` : garde explicite « Zone de test non inscriptible par <utilisateur> » au lieu d'un `mktemp`
  cryptique. Tests eux-mêmes inchangés (aucun contournement).
- Retour arrière, sauvegarde, attente, redémarrage unique, labels, revue : **inchangés**.
- Aucun `chmod 777`, aucun fichier lisible par les autres (`find -perm /077` vide contrôlé).

Empreintes git : `digorch-install.sh` `c8c1c2a4`, `run-code-tests.sh` `80e10a23`, `test-install-uid.sh` `99338071`.

### Tests

- **Régression UID distincts réels** `test-install-uid.sh` (nouveau, fichiers fictifs, ni `/opt`, ni service, ni
  secret) — job CI « DIGORCH #101 — installateur, UID distincts » (root → utilisateur système jetable
  `digtest101`) : **20 OK, 0 échec** (run https://github.com/ReC82/Dig/actions/runs/51626195713). Il reproduit
  l'ancien modèle (`mktemp` refusé) et prouve : l'utilisateur de test ne lit ni n'écrit la préparation ; un tiers
  (`nobody`) ne lit rien ; mktemp, `__pycache__`, import et `instance.env` fonctionnent dans la zone ; préparation
  intacte après les tests ; altération, mode 755 ou entrée en trop refusés ; nettoyage complet.
- Même script sans root (session) : 14 OK, 5 non applicables (ceux qui exigent deux UID).
- Banc complet `test-install.sh` (faux `/opt`, `systemctl`, `digorch`, `gh`) : **50 OK, 0 échec** (41 avant) —
  `check` réel sur copie des 3 fichiers en service : 3/3 séries (44 #101 + 8 #23 + 20 combinés) ; nouveaux cas :
  annonce des deux dossiers 700, nettoyage des deux dossiers (succès, pannes, interruptions), préparation altérée
  pendant l'attente → rien écrit et mode remis, `TMPDIR` invalide → refus propre.
- Aucune commande `sudo`, rien lancé sur `/opt`, systemd ou le service depuis la session.

### Re-test opérateur (Session Manager / SSH, hors session Claude)

```
sudo -iu ubuntu git -C /home/ubuntu/dig-worktrees/develop pull --ff-only
S=/home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh
sudo bash "$S" check
```

Attendu : les 3 empreintes « d'origine », puis
`préparation root privée : /tmp/dig-session-101-install-… (700, root) ; zone de test : /tmp/dig-session-101-tests-… (700, ubuntu)`,
`Tests de code : 3/3 séries réussies.` et **« Prêt »**. **Seulement dans ce cas** :

```
sudo systemd-run --unit=digorch-install-101 --collect bash "$S" install
journalctl -fu digorch-install-101
```

Sinon : ne rien lancer, copier la sortie dans le ticket. Après l'installation : relire le plan affiché puis
`digorch relabel <plan> --apply`.

### Classement

Bloquant MVP public : non (outillage du superviseur). P0 pour la fiabilité des statuts et e-mails.

### Décisions demandées

Aucune décision utilisateur nécessaire — seulement l'exécution opérateur ci-dessus.

### Reste à faire

Exécution `check` puis `install` par l'opérateur ; ensuite recette DIGORCH (un e-mail « Travail démarré » puis un
e-mail de fin par lot ; `backlog:concept` → SUSPENDED).
