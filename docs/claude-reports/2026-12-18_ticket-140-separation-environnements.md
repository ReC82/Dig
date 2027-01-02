# Ticket #140 — Séparer environnement développement/test et production (étude)

- Ticket : #140 « [BACKLOG][Infra] Séparer environnement développement/test et production » —
  https://github.com/ReC82/Dig/issues/140
- Date : 18/12/2026 — session DIGORCH, branche `docs/140-separation-environnements`

## 1. État réel

**Étude livrée (documentation seule), aucun changement d'infrastructure, de DNS, de code ni de
dépense.** C'est ce que demande la description du ticket (vision du propriétaire du 17/12 :
« étudier capacité AWS existante et coûts, DNS dev.dig.lodygames.com seulement proposition, aucune
création DNS/infra/dépense ni développement maintenant, conserver en backlog jusqu'au GO »).
Intégré dans `develop` ; **pas de déploiement** (un rapport seul ne change rien au jeu).

Changelog joueur : aucun (étude interne, rien de visible pour les joueurs).
Onglet Bientôt : aucune annonce (chantier non autorisé, et non visible des joueurs).

Classement : **Après lancement** (ne bloque pas le MVP public ; la plateforme unique fonctionne avec
la procédure de déploiement réversible actuelle).

## 2. Constat : la situation aujourd'hui

Relevé en lecture seule le 18/12/2026 vers 16 h 45.

| Élément | Valeur constatée |
|---|---|
| Machine | 1 seule instance EC2 **t3.medium** (2 vCPU, 3,8 Go RAM), us-east-1f, disque 96 Go (74 % utilisé, 26 Go libres) |
| Mémoire | 2,36 Go utilisés, 1,47 Go « disponibles », **swap 1,6 Go / 2 Go déjà utilisé** |
| Occupants | ~20 services d'autres projets (Jury Central, LodyQuests, PlugAdmin, FactFlip, Knovelys, LodyForge, YakkaTools, LodyLand, LodyGames Web, Docker…) + 7 superviseurs Claude ; les sessions Claude sont les plus gros consommateurs (150–350 Mo chacune) |
| Dig en production | `dig.service` (utilisateur `ubuntu`, `NODE_ENV=production`, port 3000), code = dossier git `/home/ubuntu/Dig` sur `main`, ~130 Mo de RAM |
| Base | `server/data/dig.sqlite` (11 Mo, WAL) ; sauvegardes locales `~/backups/dig` (846 Mo, 14 jours) ; copie hors machine S3 **non active** (#36 bloqué) |
| Secrets | `/etc/dig/dig.env` (root, SESSION_SECRET / ADMIN_SECRET) via drop-in systemd ; clés OpenAI `~/.config/dig/openai.env` et SMTP `~/.config/plugadmin/smtp.env` **dans le HOME de `ubuntu`** |
| Recette | aucun environnement de recette : tests automatisés locaux + GitHub Actions, copie de la base démarrée sur un port 31xx pendant le déploiement, puis recette par le propriétaire **en production** |
| Domaines | `dig.lodygames.com` (officiel) et `dig.lodylands.com` (nginx → 127.0.0.1:3000, Certbot) |

### Garde-fous déjà présents dans le code (réutilisables pour un environnement de test)

- `DB_FILE` / `SESSIONS_DIR` : base et sessions entièrement paramétrables.
- E-mails : le SMTP partagé et les mails de saison automatiques ne partent **qu'en production ET
  sur la base nommée `dig.sqlite`** (`server/mailer.js`, `server/seasonMail.js`). Une instance de
  test avec `DB_FILE=staging.sqlite` n'envoie donc rien par défaut.
- `server/seed-test.js` refuse de viser `dig.sqlite` (garde B10, `server/testDbGuard.js`).
- OAuth Discord / X / Google : origines autorisées par variable (`SOCIAL_ORIGINS`, `DISCORD_ORIGINS`, `X_ORIGINS`), défaut
  production = les deux domaines officiels.
- `CANONICAL_HOST`, `PUBLIC_BASE_URL`, en-tête `X-Robots-Tag` : déjà configurables.
- Publicité : domaines autorisés en base (`allowed_hosts`), un autre domaine ne reçoit rien.

### Points qui empêchent aujourd'hui une séparation propre (à corriger le jour du GO)

1. **Pas de notion d'environnement** : tout repose sur `NODE_ENV=production` (cookies sécurisés,
   HTTPS…). Une instance de test publique doit être en `production` pour ses cookies, mais alors
   `DIG_AI_FAKE` (IA simulée) est **refusé** (`server/blockAi.js`, `server/iconStudio.js`) → une
   recette du panel d'icônes en test dépenserait de vraies générations OpenAI.
2. **Secrets partagés par le HOME** : un service de test lancé par l'utilisateur `ubuntu` lit la
   même clé OpenAI et le même SMTP que la production. Isolation = utilisateur système distinct.
3. **Aucun signe visuel** « environnement de test » côté joueur/admin (risque de confusion).
4. **Le pipeline DIGORCH déploie directement en production** (`develop` → avance rapide de `main`
   → `scripts/deploy.sh`) ; la politique bêta #139 s'appuie explicitement sur cette plateforme
   unique et doit être révisée à la séparation.
5. Domaines codés en dur comme valeurs par défaut (OAuth, mails, `CANONICAL_HOST`) : ils sont
   surchargeables par variables, ce qui suffit, mais il faudra les lister dans un fichier d'env
   de recette.

## 3. Architecture cible proposée

```
 develop ──(tests CI verts)──► RECETTE  dev.dig.lodygames.com   (données synthétiques)
                                  │ validation fonctionnelle du propriétaire
 main ◄──(avance rapide)──────────┘
   └──► PRODUCTION  dig.lodygames.com / dig.lodylands.com (base réelle)
```

| | Production | Recette (dev/test) |
|---|---|---|
| Code | `main`, `/home/ubuntu/Dig` (inchangé) | `develop`, dossier séparé (ex. `/srv/dig-staging` ou `/home/digstaging/app`) |
| Service | `dig.service`, port 3000 | `dig-staging.service`, port 3200, `Restart=always`, `MemoryMax=300M` |
| Utilisateur | `ubuntu` | **`digstaging`** (sans accès au HOME `ubuntu` ni à `/etc/dig/dig.env`) |
| Secrets | `/etc/dig/dig.env` | `/etc/dig/dig-staging.env` (SESSION_SECRET et ADMIN_SECRET **différents**) |
| Base | `dig.sqlite` réelle | `staging.sqlite` **synthétique** (seed-test + comptes de test) ; jamais de copie brute de la prod |
| E-mails | SMTP réel | `MAIL_TRANSPORT=file` ou `off` (boîte de dépôt locale lisible en admin) |
| IA (icônes, textes) | clé réelle, plafond panel | `DIG_AI_FAKE=1` autorisé via `DIG_ENV=staging` |
| OAuth / pub / Discord / X | actifs selon réglages | désactivés, ou applications OAuth de test séparées |
| Accès | public | protégé (auth basique nginx ou liste d'IP) + `noindex` + bandeau « RECETTE » |
| Sauvegarde | quotidienne + pré-déploiement | inutile (données jetables) ; « reset » de la base de recette en un clic |
| Déploiement | `scripts/deploy.sh` après validation | `scripts/deploy.sh` paramétré (`APP_DIR`, `SERVICE`, `PORT`, `DB_FILE`, verrou distinct) à chaque push vert sur `develop` |

**Données de test.** Une recette réaliste a parfois besoin de volumes proches de la production ;
la seule copie acceptable serait **anonymisée** (pseudos, e-mails, IP, jetons, sessions et liens
de réinitialisation remplacés ou supprimés) par un script dédié, jamais transmise ni commitée. À
décider par le propriétaire (question 4). Par défaut : données 100 % synthétiques.

**Code à prévoir le jour du GO (petit, rétrocompatible).** Variable `DIG_ENV`
(`production` par défaut, `staging`) : bandeau visible, `noindex`, `DIG_AI_FAKE` permis en
staging, envoi d'e-mails réels interdit en staging, endpoints de paiement/publicité coupés,
`/api/version` qui renvoie l'environnement ; paramétrage de `scripts/deploy.sh` pour la recette ;
doc `docs/OPERATIONS.md`. Estimation : 1 à 2 sessions de développement.

## 4. Options d'hébergement et coûts

Tarifs publics AWS us-east-1 à la demande connus à date (à reconfirmer dans la console avant tout
achat ; hors taxes, hors transfert sortant négligeable pour une recette).

| Option | Description | Coût mensuel estimé | Avantages | Risques |
|---|---|---|---|---|
| **A. Même machine** | 2ᵉ instance Dig (`dig-staging`, utilisateur dédié, port 3200) + vhost nginx + certificat Certbot | **0 €** de plus | immédiat, aucune ressource AWS | RAM déjà tendue (swap 1,6 Go) : +~130–200 Mo ; une panne machine touche les deux ; isolation par utilisateur Unix seulement |
| **B. Petite instance dédiée** | t4g.small (2 vCPU ARM, 2 Go) + 20 Go gp3 | ≈ **14 $** (≈ 12,3 $ instance + 1,6 $ disque) ; t3.small x86 ≈ 17 $ | isolation complète (IAM, disque, secrets, réseau) ; aucune charge sur la prod | nouvelle ressource AWS à créer et maintenir (mises à jour, Certbot) ; better-sqlite3 à compiler/prébuild en ARM |
| **C. Agrandir la machine actuelle** | t3.medium → t3.large (8 Go) puis option A | ≈ **+30 $** (≈ 30 $ → 61 $) | soulage aussi tous les autres projets (swap actuel) | redémarrage de la machine (coupure de tous les services quelques minutes) ; isolation identique à A |
| **D. Recette éphémère** | instance de recette démarrée seulement pendant une campagne de test, sur la machine actuelle | 0 € | aucune charge permanente | pas d'adresse stable pour le propriétaire ; ce que font déjà les contrôles 31xx |

Une instance réservée (1 an) ou un Savings Plan réduit B/C d'environ 30–40 %.

**Recommandation : A tout de suite après le GO (gratuit, réversible en supprimant un service et un
vhost), avec utilisateur système dédié et `MemoryMax`.** Seuil de passage à B : si la machine
dépasse durablement 1,8 Go de swap ou si l'OOM-killer touche un service, ou si le propriétaire
veut une isolation IAM complète avant d'ouvrir des fonctions payantes (VIP #130, paiements). C est
une décision multi-projets (elle concerne tous les services de la machine), pas propre à Dig.

**DNS (proposition seulement, rien n'a été créé)** : `dev.dig.lodygames.com` (enregistrement A
vers l'IP de la machine pour A/C, ou de la nouvelle instance pour B), certificat Let's Encrypt
via Certbot. Variante sans nouveau sous-domaine public : accès via tunnel SSH (`ssh -L`), mais
inutilisable sur smartphone.

## 5. Pipeline de promotion proposé

1. Ticket → branche → tests locaux + GitHub Actions verts → fusion dans `develop`.
2. **Déploiement automatique de `develop` en recette** (même `deploy.sh`, cible recette) ; reset
   éventuel des données synthétiques.
3. Recette fonctionnelle du propriétaire sur `dev.dig.lodygames.com` (comptes de test fournis).
4. Validation → avance rapide de `main` vers ce SHA exact → `scripts/deploy.sh` production
   (sauvegarde vérifiée, santé, retour arrière automatique — inchangé).
5. Retour arrière production : inchangé (`git reset --keep` + redémarrage ; base jamais restaurée
   automatiquement).

Effet sur la politique bêta #139 : la règle « déployé ET activé sans seconde validation » devra
être reformulée — soit elle s'applique désormais à la **recette** (et la production attend la
validation), soit elle reste valable en production pour les corrections et l'UX seulement. C'est
une décision du propriétaire (question 3).

## 6. Vérifications effectuées / non effectuées

Effectuées (lecture seule) : métadonnées locales de l'instance (type, zone), mémoire/disque,
services actifs, unité `dig.service` (sans lire `/etc/dig/dig.env`), vhosts nginx (noms seulement),
variables d'environnement lues par le code, garde-fous e-mail/IA/seed.

Non effectuées (volontairement, conformément au ticket et aux règles) : aucun appel à l'API AWS,
aucune lecture de facture ni de quota, aucun DNS, aucun service créé, aucun code modifié. Les prix
ci-dessus sont des tarifs publics à reconfirmer.

Impact sur les données des joueurs : **aucun**.

## 7. Choix techniques faits seul

- Livrer une étude au lieu de rien : le ticket demande explicitement d'« étudier capacité et
  coûts » tout en interdisant la création ; l'étude est le seul livrable autorisé.
- Aucune annonce Bientôt ni changelog : chantier non autorisé et invisible des joueurs.
- Pas de déploiement : documentation seule.

## 8. Décisions demandées au propriétaire

1. **GO pour lancer la séparation ?** Options : (a) maintenant, (b) avant l'ouverture de fonctions
   payantes (VIP/paiements), (c) plus tard. Recommandation : (b), car c'est le moment où une erreur
   en production coûte le plus.
2. **Hébergement** : A (même machine, 0 €), B (petite instance dédiée ≈ 14 $/mois) ou C (machine
   agrandie ≈ +30 $/mois, décision multi-projets). Recommandation : A, avec passage à B selon le
   seuil décrit.
3. **Politique bêta #139 après séparation** : (a) activation automatique en recette seulement, la
   production attend ta validation ; (b) corrections/UX directement en production, fonctionnalités
   via la recette. Recommandation : (b), pour ne pas ralentir les corrections.
4. **Données de recette** : (a) 100 % synthétiques ; (b) copie anonymisée de la production
   rafraîchie à la demande. Recommandation : (a) d'abord, (b) seulement si un besoin de volume réel
   apparaît.
5. **Accès à la recette** : (a) mot de passe nginx partagé avec les testeurs choisis ; (b) réservé
   au propriétaire. Recommandation : (a).

## 9. Reste à réaliser (après GO, classement « Après lancement »)

- Code : `DIG_ENV`, bandeau, coupure mails/IA/paiements/pub en recette, `deploy.sh` paramétré,
  script de reset/seed de la base de recette, doc OPERATIONS.
- Infra (par le propriétaire ou avec autorisation sudo explicite) : utilisateur `digstaging`,
  unité `dig-staging.service`, `/etc/dig/dig-staging.env`, vhost nginx + Certbot, enregistrement DNS.
- DIGORCH : étape « déployé en recette » avant la production, mails de recette.

---

# Mise à jour du 02/01/2027 — préparation de la séparation (phase 1)

- Ticket : #140 « [P1][Infra/Release] Séparer DEV et PROD sur deux serveurs — validation Lloyd et bêta 100 joueurs » — https://github.com/ReC82/Dig/issues/140
- Branche : `feature/140-separation-dev-prod` (partie de `develop` `23c8cd4`)

## État réel

**NON EN LIGNE / en développement.** Rien n'a changé sur le jeu en service (`c370f1b`), le serveur, les DNS, les droits ou la file de travail.
Déjà livré : l'étude du 18/12 → Cette session : tout ce qu'il faut pour installer, tester et protéger la PROD, essayé sur des serveurs jetables.

Le travail reste **volontairement sur sa branche**, ni fusionné dans `develop` ni déployé : aujourd'hui, ce qui entre dans `develop` part en
production avec le ticket suivant, et le ticket demande d'attendre le GO de bascule.

- Changelog joueur : aucun (rien de visible). Onglet Bientôt : aucun (infrastructure, pas une fonctionnalité). API IA : aucun appel.
- Classement : bloquant pour l'ouverture à 100 joueurs (#302).

## Ce qui est prêt

| Sujet | Livré | Fichiers |
|---|---|---|
| Serveur PROD vierge | installation relançable sans risque : pare-feu, SSH, TLS, service sans droits, sauvegarde, surveillance | `deploy/vps/install.sh` |
| VPS reçu le 02/01 | contrôle de la machine, compte personnel, **socle sans site public**, clé AWS bridée, secours contre le verrouillage SSH | `deploy/vps/enroll.sh`, `install.sh --socle` |
| Deux environnements | DEV ne peut envoyer ni e-mail, ni notification, ni appel IA ; bandeau DEV ; refus de démarrer si incohérent | `server/deployEnv.js` |
| Validation par Lloyd | liste exhaustive des tickets, archive immuable, code du téléphone vérifié par le serveur, retour automatique | `scripts/release/`, `deploy/vps/dig-release`, deux actions GitHub |
| Bascule | export et import comparés table par table, page « a déménagé », partie des invités reprise | `scripts/release/migrate-data.sh`, `deploy/vps/old-domain/`, `public/js/originMove.js` |
| Charge | joueurs fictifs, contrôle de chaque solde et stock | `tools/load/` |
| Jeu plus rapide | vue du village calculée deux fois plus vite, résultat identique | `server/village.js`, `server/crops.js`, `server/adventures.js` |

Mode d'emploi complet, du téléphone à la bascule : `docs/PROD-DEV.md` (sur la branche). Il contient la règle qui remplacera #139, **non installée**.

## Audit du serveur actuel (lecture seule, 02/01)

- t3.medium partagé : 2 vCPU, 3,8 Go (2,4 disponibles), 1,5 Go de swap utilisé, disque à 82 %. Le jeu occupe 100 à 148 Mo.
- Base de 22 Mo, 8 comptes. Sauvegardes locales et copies hors machine du 01 et du 02/01 présentes.
- Trafic réel du 30/12 au 02/01 : 6,4 requêtes par minute et par joueur actif en moyenne, 3 joueurs simultanés au plus, 2 erreurs 5xx sur environ 65 000.
- Node 22.23.0. `npm audit` : 1 alerte modérée (`semver`).
- À transporter ou refaire : base, clé des notifications, secrets (nouveaux), adresses de retour Google, Discord et X, domaine autorisé de la publicité.

## Test de charge

Banc du 02/01, à travers nginx et TLS, jeu limité à **1 cœur et 600 Mo**, 60 s de mesure par palier après l'arrivée de tous. Seuils du ticket : p95 sous
300 ms, 5xx sous 0,1 %, aucun « SQLite busy » inattendu, aucune perte ni duplication, environ 30 % de marge.

| Joueurs simultanés | Requêtes/s | p95 | p99 | 5xx | Cœur utilisé (moyen / pic) | Mémoire | Base intacte | Seuils |
|---|---|---|---|---|---|---|---|---|
| 10 | 3,5 | 24 ms | 57 ms | 0 | 3 % / 8 % | 83 Mo | oui | tenus |
| 25 | 8,9 | 32 ms | 92 ms | 0 | 8 % / 14 % | 97 Mo | oui | tenus |
| 50 | 18,3 | 41 ms | 124 ms | 0 | 17 % / 24 % | 95 Mo | oui | tenus |
| 100 | 35,8 | 46 ms | 94 ms | 0 | 36 % / 54 % | 95 Mo | oui | tenus |
| 150 | 54,3 | 54 ms | 80 ms | 0 | 43 % / 55 % | 110 Mo | oui | tenus |
| 300 | 105,2 | **628 ms** | 852 ms | 0 | 77 % / 90 % | 128 Mo | oui | **dépassés** |

Second passage complet du même banc, sur d'autres machines GitHub : p95 de 15, 89, 29, 23, 81 et **116 ms** pour 10, 25, 50, 100, 150 et 300 joueurs, toujours sans 5xx ni
perte. Les résultats varient donc d'une machine à l'autre : 150 joueurs passent deux fois sur deux, 300 une fois sur deux.

**Essai de durée : 100 joueurs pendant 12 min**, avec une clôture de saison et une sauvegarde de la base pendant la mesure : p95 42 ms, p99 133 ms, 0 erreur 5xx
sur 25 197 requêtes, cœur à 20 % en moyenne (pic 38 %), 116 Mo. 7 950 écritures confirmées aux joueurs ; contrôle final de la base sans anomalie.
Second passage : p95 17 ms, 0 erreur 5xx.

Aucun « SQLite busy », aucun redémarrage, chaque solde vérifié au centime après chaque achat ou vente. Chaque joueur fictif fait environ 21 requêtes par minute,
contre 6,4 mesurées en réel : le banc est plus exigeant que l'usage constaté.

**Point faible : l'arrivée groupée.** Première visite et connexion durent en général 0,5 s, mais 4 s pour les plus lents quand 150 joueurs arrivent en 37 s. À surveiller
après un redémarrage ou une annonce. Non mesuré : le Grimoire, qui répond « indisponible » sur une base neuve.

**Ce que ces chiffres ne disent pas** : ils viennent de machines GitHub jetables, pas du VPS Contabo, dont les cœurs sont partagés. Ne pas annoncer « 100 joueurs
supportés » avant d'avoir refait le même banc sur le VPS. Joueurs fictifs avec des parties récentes ; envois réels d'e-mails et de notifications non mesurés.

Corrigé grâce au banc : la vue du village (p95 de 1 095 ms à 100 joueurs au premier essai, arrivées comprises) ; une erreur 502 quand nginx réutilisait
une connexion déjà fermée ; l'écoute de nginx sur les machines d'essai. Le premier essai et les suivants ne se comparent pas exactement : la mesure a
aussi été séparée de l'arrivée des joueurs.

## Sécurité : le point à régler avant la bascule

Les sessions de travail utilisent le compte GitHub de Lloyd. Une approbation GitHub seule ne prouverait donc pas que Lloyd a validé. Le **code du
téléphone**, vérifié par le serveur PROD, tient déjà. Il faut en plus un **compte GitHub distinct** pour les sessions. Les protections de GitHub
(approbation, branche protégée) sont gratuites tant que le dépôt est public ; elles ne sont pas encore activées.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 413/413 fichiers, **3330/3330 réussis** en 23 min (commit `d3f98a6`).
- **GitHub Actions** : CI `success` (https://github.com/ReC82/Dig/actions/runs/53310074938), banc `success` deux fois (https://github.com/ReC82/Dig/actions/runs/53307180223 et https://github.com/ReC82/Dig/actions/runs/53310053355).
- **Installation complète d'un serveur vierge : 38/38 contrôles**, dont socle sans page publique, secours SSH, faux code, code réutilisé, archive modifiée, version défectueuse, retour arrière, restauration sur
  une copie, transfert des données, SSH par clé seulement.
- **Changement d'adresse dans Chrome** : partie d'un invité reprise une seule fois, jamais par-dessus une partie, liens conservés. Captures 390 px relues, pas de
  contrôle à 320 px ni sur téléphone réel.
- Vue du village : résultat identique avant et après l'optimisation (3 joueurs fictifs).
- **Version servie** : `c370f1b`, inchangée. Migration réelle, DNS, certificat public, e-mails et notifications réels : **non essayés**, ils demandent le VPS et un GO.
- Les deux actions « 1. Préparer une version » et « 2. Mettre en production » n'ont **pas encore tourné sur GitHub** : il faut qu'elles soient sur `main`. Leurs scripts sont testés.

## Choix faits seul

- Code du téléphone en plus de l'approbation GitHub : seule protection indépendante du compte partagé.
- Retour arrière du code seulement, jamais de la base : les migrations restent en ajout seul.
- La clé AWS du VPS ne sait que lire l'état et proposer une version ; le code du téléphone de Lloyd reste obligatoire.
- `--db` accepte `sqlite` seulement ; le choix PostgreSQL appartient à #303. Les endroits à adapter sont listés dans le guide.

## GO reçu pendant la session, et point de contrôle

Lloyd a donné à 14:28 UTC le GO pour l'installation de base du VPS **seulement**. DIGORCH n'a aucun accès à cette machine : Lloyd lance les commandes de
`docs/PROD-DEV.md`, « Prochain jalon : préparer le VPS », reprises dans le commentaire du ticket. Le socle est le point de contrôle demandé. Après « socle ok » :
page neutre de maintenance, Nginx, certificat pour play-dig.com et www, sauvegarde et restauration d'essai. **La page de maintenance et la redirection de www ne sont
pas encore écrites.** Matériel constaté par Lloyd : 6 cœurs, 11 Gio, 191 Gio libres, pas de swap.

dig.lodygames.com reste conservé durablement (décision du 02/01) : il renverra vers play-dig.com, jamais vers DEV.

## Décisions demandées

1. **Lancer les 6 étapes et répondre « socle ok »** : c'est la seule action qui bloque la suite.
2. **Mesure de charge sur le VPS** : commandes lancées par Lloyd, ou accès root de quelques heures à une session puis réinstallation ? Recommandé : par Lloyd.
3. **Compte GitHub distinct pour les sessions de travail ?** Recommandé : oui, avant la bascule.
4. **Sauvegardes hors du VPS : où ?** Recommandé : le stockage S3 existant, avec un identifiant neuf en écriture seule (coût faible, à confirmer).
5. **Génération d'images IA depuis le panel PROD ?** Recommandé : non au départ, sur DEV seulement.

La date de bascule viendra après la décision SQLite ou PostgreSQL (#303) et le banc sur le VPS. Jamais un lundi vers 01:00.

## Reste à réaliser

Socle, page de maintenance, certificat et redirection de www sur le VPS, banc et restauration réels dessus, DEV sur AWS, réglages GitHub, décision #303, puis bascule. Chaque étape attend son GO. Le ticket
ne peut pas être fermé avant la preuve des deux environnements.

## Nettoyage

`end-ticket 140 --apply` : 3 éléments supprimés (13,3 Mo : dossier de session, deux bases de test), 0 échec, 17,24 Go libres. Conservés : le worktree et la branche (non intégrée).

---

# Mise à jour du 02/01/2027, deuxième session — étape suivante du VPS prête

## État réel

**NON EN LIGNE / en développement.** Jeu en service (`c370f1b`), serveur AWS, DNS et VPS inchangés par cette session.
Déjà livré : installation, validation par code, bascule et banc, essayés sur serveurs jetables → Cette session : **la page de maintenance, le certificat, la
redirection de www, l'essai de restauration et la mesure de charge sur le VPS**, prêts à copier. Toujours sur la branche, ni fusionné ni déployé (même raison).

Aucun nouveau commentaire de Lloyd depuis les 6 étapes publiées à 14:47 UTC. À 14:51 UTC, play-dig.com ne répondait ni en http ni en https, ce qui est l'état attendu.
DIGORCH n'a aucun accès au VPS : impossible de savoir d'ici si le socle est posé.

## Ce qui est nouveau

| Besoin du GO | Livré | Fichier |
|---|---|---|
| Page neutre sans donnée | « Site en préparation » en 4 langues, code 503, non indexée, aucun lien avec le jeu | `install.sh --maintenance`, `deploy/vps/maintenance/` |
| TLS play-dig.com et www | certificat demandé, renouvelé et rechargé tout seul ; www renvoie vers l'adresse principale | `install.sh --www --tls certbot` |
| Rien d'exposé par erreur | adresse IP seule ou nom inconnu : aucune réponse | `install.sh` |
| Surveillance locale | active dès le socle (disque, mémoire, nginx, certificat), jeu et sauvegarde ensuite | `deploy/vps/dig-watch` |
| Sauvegarde testable | sauvegarde, accident simulé, restauration comparée, copie abîmée refusée, sur base fictive | `deploy/vps/restore-drill.sh` |
| Charge sur le vrai VPS | une commande, jeu fictif en local, désinstallé ensuite, résultat publiable | `tools/load/bench-vps.sh` |

**Trois défauts corrigés avant qu'ils ne touchent le VPS** : le socle ferme les ports web et la demande de certificat partait avant leur réouverture, elle aurait donc
échoué ; la surveillance ne contrôlait rien avant l'installation du jeu ; un certificat déjà présent n'était pas étendu aux anciennes adresses lors de la bascule.

## Vérifications

- **Code testé** : `f9bf11468b80061fc04770ca94e881f87357acf0` ; ensuite, seuls des `.md` ont changé.
- **Tests locaux** : profil CRITIQUE, 413/413 fichiers, **3332/3332 réussis** en 23 min 08 s, suite exécutée.
- **GitHub Actions** : CI `success` (https://github.com/ReC82/Dig/actions/runs/53315372136), banc `success` (https://github.com/ReC82/Dig/actions/runs/53315372131).
- **Serveur vierge : 47/47 contrôles** (38 auparavant) : certificat réellement demandé à une autorité d'essai avec le pare-feu du socle, renouvelé, étendu à la bascule ; page neutre
  à toutes les adresses ; restauration sur base fictive. Changement d'adresse rejoué dans Chrome : réussi.
- **Mesure lancée comme dans le guide** : essai court réussi, tout est désinstallé ensuite et la page publique n'a pas bougé.
- **Version servie** : `c370f1b`, inchangée. Trois essais du banc ont échoué avant le bon : une page 404 corrigée, puis deux contrôles trop pressés ou mal réglés.

Troisième passage de charge, machines GitHub, jeu limité à 1 cœur (même réserve qu'avant : ce n'est pas le Contabo) :

| Joueurs × secondes | p95 | p99 | 5xx | Cœur moyen / pic | Base | Verdict |
|---|---|---|---|---|---|---|
| 50 × 60 | 109 ms | 341 ms | 0 | 13 / 20 % | intacte | tenu |
| 100 × 60 | 76 ms | 172 ms | 0 | 27 / 34 % | intacte | tenu |
| 150 × 60 | 58 ms | 103 ms | 0 | 45 / 63 % | intacte | tenu |
| 300 × 60 | 270 ms | 352 ms | 0 | 87 / 100 % | intacte | **dépassé** (marge processeur) |
| 100 × 720, avec clôture et sauvegarde | 16 ms | 25 ms | 0 | 16 / 29 % | intacte | tenu |

150 joueurs passent donc trois fois sur trois. 300 ne tiennent pas sur un seul cœur.

Non essayé : le vrai VPS et Let's Encrypt lui-même (remplacé par une autorité d'essai qui suit le même protocole). Impact sur les joueurs : aucun.

## Recette UX

Page de maintenance relue à 320, 390 et 1280 px : lisible, sans défilement ni texte coupé (U2, U15, U16 tenus). Pas d'illustration, volontairement : page neutre. API IA : aucun appel.
Changelog joueur et onglet Bientôt : aucun (infrastructure, rien de visible en jeu).

## Choix faits seul

- Certificat par fichier déposé sur le port 80 : ne dépend pas de la configuration de nginx et vaut aussi pour les renouvellements.
- Mesure de charge refusée dès qu'un jeu est installé : elle ne pourra jamais toucher de vrais joueurs.
- Étape publiée à l'avance, mais à lancer seulement après « socle ok » : le GO demande un point de contrôle entre les deux.

## Décisions demandées

1. **Lancer les étapes 1 à 6 et répondre « socle ok »**, puis les étapes 7 à 9 de `docs/PROD-DEV.md`.
2. **GO pour la mesure de charge sur le VPS ?** Recommandé : oui, juste après la page de maintenance, tant que le serveur est vide.
3. Inchangées : compte GitHub distinct (recommandé : oui), sauvegardes S3 (oui), images IA depuis le panel PROD (non au départ).

## Reste à réaliser

Étapes 1 à 9 et mesure sur le VPS, DEV sur AWS, réglages GitHub, décision #303, puis bascule. Le ticket reste ouvert jusqu'à la preuve des deux environnements.

## Nettoyage

`end-ticket 140 --apply` : 2 éléments supprimés (1,5 Mo : dossier de session, une base de test), 0 échec, 17,23 Go libres. Conservés : le worktree et la branche (non intégrée).

---

# Session du 02/01/2027, troisième partie : cloud-init et outils de compilation

- Ticket : #140 « Séparer DEV et PROD sur deux serveurs » — https://github.com/ReC82/Dig/issues/140

## État réel

**NON EN LIGNE, en développement.** Déjà livré : socle, page de maintenance, certificat et essai de restauration, posés et validés par Lloyd le 02/01 → Cette
session : correction des deux réserves, l'échec `cloud-init` et les outils de compilation absents. Le jeu servi (`c370f1b`), AWS, le DNS et le VPS n'ont pas été
touchés par la session. Bloquant pour la bêta à 100 joueurs. Branche `feature/140-separation-dev-prod`, code `67e2695d0e40374b8e6d0185c5ea5b20171b8701`.
Rien sur `develop` : ce qui y entre part en production avec le ticket suivant, et le ticket demande d'attendre le GO de bascule.

## Cause et correction

**cloud-init.** Les commandes `bootcmd` de l'hébergeur tournent à chaque démarrage et rechargent `sshd` avant qu'il existe. D'où le code 1, sans effet sur le
réseau. Cause établie à partir de la description de Lloyd et du code de `cloud-init` ; la configuration réelle n'a pas été lue.
`deploy/vps/cloud-init-fix.py` (`check`, `apply`, `verify`, `undo`) ajoute un seul fichier qui retire l'étape `bootcmd`. Il n'efface pas l'erreur, ne réinitialise
pas `cloud-init`, ne redémarre rien, n'affiche aucun contenu de l'hébergeur, et refuse d'agir si ces commandes font autre chose que du SSH.
`install.sh` refuse désormais de publier le jeu en PROD tant qu'une étape de `cloud-init` est en échec.

**Compilation.** `better-sqlite3` est compilé sur place, et un Ubuntu neuf n'a pas `make`. Les machines GitHub l'ont déjà, ce qui a caché le défaut.
`deploy/vps/native-tools.sh` installe les outils s'ils manquent (restauration, mesure de charge) ; le socle les pose aussi. En cas d'échec, les lignes utiles
s'affichent, sans adresse, nom de serveur, identifiant ni jeton. Aucune mise à jour npm.

## Vérifications

- Machine virtuelle Ubuntu 24.04 réellement redémarrée, configuration NoCloud fictive : **36/36** (https://github.com/ReC82/Dig/actions/runs/53324250604).
  Échec reproduit ; corrigé ; réseau identique octet pour octet et SSH toujours durci après redémarrage ; `undo` fait revenir l'échec, accès intact.
- Même machine, outils de compilation retirés et module précompilé interdit : restauration réussie. Outils retirés de nouveau : mesure de charge du guide réussie
  (palier court, 10 joueurs), page de maintenance intacte ensuite. Échec forcé de compilation : diagnostic affiché.
- Pire cas essayé : nouvelle identité de machine, `cloud-init` rejoue tout et redemande les mots de passe SSH. Ils restent refusés.
- Trouvé par le banc : `systemctl reload ssh` à ce stade bloque le démarrage au lieu d'échouer. Le VPS démarre, il utilise donc une autre forme.
- Tests locaux, profil CRITIQUE : 3334/3334 verts, 413 fichiers sur 413 (code `67e2695` ; seuls des `.md` ont changé ensuite).
- GitHub Actions sur `67e2695` : CI success (https://github.com/ReC82/Dig/actions/runs/53324250485), banc success, charge comprise.
- **Non vérifié** : la correction `cloud-init` et la mesure complète sur le vrai VPS. Si son cas diffère, `check` le dit et rien n'est modifié.

API IA : aucun appel. Recette UX : sans objet, aucun écran. Changelog joueur et onglet Bientôt : rien (préparation du serveur). Données des joueurs : aucun impact.

## Choix faits seul

- Retirer la seule étape fautive plutôt que désactiver `cloud-init` : le réseau garde exactement le même fonctionnement.
- Fichier séparé plutôt que modifier la configuration de l'hébergeur : annulable en supprimant un fichier.
- Outils de compilation laissés sur le serveur : ils servent aux essais, le jeu en service n'en dépend pas.

## Test à faire par le propriétaire

Pas de test en jeu. Sur le VPS : correction `cloud-init` et redémarrage, puis mesure de charge (GO reçu le 02/01). Commandes dans le ticket et `docs/PROD-DEV.md`.

## Décisions demandées

1. Compte GitHub distinct pour les sessions, avant la bascule ? Recommandé : oui.
2. Sauvegardes hors du VPS : S3 actuel, identifiant neuf en écriture seule ? Recommandé : oui, coût à confirmer.
3. Images IA depuis le panel PROD ? Recommandé : non au départ.

## Reste à réaliser

Ces deux étapes sur le VPS, choix du moteur (#303, mesure à refaire s'il change), sauvegardes hors machine, règles GitHub, puis GO de bascule.

## Nettoyage

**Nettoyage fin de ticket #140** : 3 élément(s) supprimé(s) (1.9 Mo) · libre 17.23 Go → 17.24 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-140-V82KUW (4 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-140/server/data/test-trial-hub-269-1525669.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-140/server/data/test-trial-hub-269-1540876.sqlite (968 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-140 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

# Session du 02/01/2027, quatrième partie : lenteur du VPS et chemin vers la première bêta

## État réel

**NON EN LIGNE, en développement.** Déjà livré : socle, page de maintenance, certificat et essai de restauration validés par Lloyd → Cette session : goulots trouvés et
corrigés, reste du travail sur le VPS réuni en une commande. Le jeu servi (`c370f1b`), AWS, le DNS et le VPS n'ont pas été touchés. Branche `feature/140-separation-dev-prod`, code
`9a2b798ccc6705b261f3ec8a1d05c6c495ddc790`. Rien sur `develop` : ce qui y entre part en production avec le ticket suivant.

Arbitrage de Lloyd à 18:01 UTC : 100 joueurs simultanés n'est plus une condition de la première bêta. Première vague de 10 à 20 personnes, latence modérée acceptable si elle est notée.

## Cause de la lenteur

Le jeu n'utilise qu'un cœur. Une requête y coûtait 25 à 35 ms sur le VPS, contre 4 à 10 ms sur GitHub : le cœur saturait et les requêtes attendaient leur tour. Ni le disque, ni nginx (1 %), ni
le générateur n'expliquent l'écart. La raison pour laquelle ce cœur est plus lent (processeur ou partage avec d'autres clients) reste inconnue ; la commande du VPS la mesure.

Corrigé, sans changer de règle, de donnée ni de format : ordres SQL gardés compilés (568 → 314 par sauvegarde), 16 transactions → une seule, catalogues partagés au lieu d'être recopiés, formateurs
de date gardés, fichier de session réécrit au plus toutes les 10 min, mots de passe calculés hors du fil du jeu. Détail : `docs/PROD-DEV.md`.

## Mesures (banc GitHub, p95)

| | Avant | Après |
|---|---|---|
| Cœur ralenti, 50 joueurs, trois passages | 695 / 601 / 658 ms | 56 / 271 / 75 ms |
| Cœur ralenti, 100 joueurs, trois passages | 864 / 4 436 / 1 725 ms | 133 / 174 / **925** ms |
| Cœur normal, 100 joueurs, trois passages | 166 / 54 / 26 ms | 11 / 9 / 10 ms |
| Cœur normal, 100 joueurs, 12 min, clôture et sauvegarde | non refait | 11 ms, p99 17 ms, 0 erreur 5xx, base intacte |

Un passage sur trois dépasse encore 300 ms à 100 joueurs sur cœur ralenti. **100 joueurs sur le VPS n'est donc pas prouvé.** L'arrivée groupée de 100 joueurs y est aussi lente (jusqu'à 44 s dans l'imitation).

## Session unique sur le VPS

`deploy/vps/session.sh` : correction de cloud-init, redémarrage, vérification SSH, mesure, résultat dans `/root/dig-session.txt`. Si un contrôle initial échoue, rien n'est modifié. Un défaut a été trouvé par
le banc : relancée sans redémarrage, la suite ne partait pas, car sa minuterie restait active. Corrigé et rejoué.

## Vérifications

- Tests locaux, profil CRITIQUE : 3340/3340 verts, 414 fichiers sur 414, 20 min 50 s, preuve exécutée `eb6993878a5b` (seuls des `.md` ont changé ensuite).
- GitHub Actions sur `9a2b798` : CI success (https://github.com/ReC82/Dig/actions/runs/53335491222) ; banc success (https://github.com/ReC82/Dig/actions/runs/53335491134), dont machine virtuelle redémarrée 41/41.
- Migration répétée sur une copie de la base réelle : 431 tables et 8 comptes identiques, 22 s. Copie supprimée.
- **Non vérifié** : la commande sur le vrai VPS, et le jeu installé en PROD avec ses vrais secrets.

API IA : aucun appel. Recette UX : sans objet, aucun écran. Changelog joueur et onglet Bientôt : rien, la branche n'est pas déployée. Données des joueurs : aucun impact.

## Choix faits seul

- SQLite gardé pour la première bêta : environ un quart du travail du serveur, et PostgreSQL demanderait de réécrire tout le serveur en asynchrone. Recommandation déposée dans #303.
- Qualification réduite à 10 joueurs (2 min) puis 20 joueurs (5 min) avec clôture de saison et sauvegarde, selon l'arbitrage.
- Commentaire publié avant la fin des tests, puis complété : Lloyd demandait le prochain geste sans attendre. Il a été corrigé pour inclure le passage à 925 ms.

## Test à faire par le propriétaire

Pas de test en jeu. Une commande sur le VPS, dans le commentaire du ticket, puis coller `/root/dig-session.txt`.

## Décisions demandées

1. Intégrer la branche au jeu actuel ? Recommandé : oui, dès maintenant. Elle accélère le jeu et fait apparaître les boutons GitHub de mise en PROD. Elle ne bascule rien.
2. Sauvegarde hors du VPS : S3 actuel, identifiant neuf en écriture seule ? Recommandé : oui, coût à confirmer.
3. Compte GitHub distinct pour les sessions ? Recommandé : oui.
4. Images IA depuis le panel PROD ? Recommandé : non au départ.

## Reste à réaliser

Commande VPS, intégration, secrets et installation du jeu vide, parcours joueur et sécurité, copie hors VPS, inscriptions sur invitation, textes légaux, puis GO de bascule après lundi 01:00. Tableau GO / NO-GO :
`docs/PROD-DEV.md`. Lundi reste possible, sans être promis.

## Nettoyage

**Nettoyage fin de ticket #140** : 4 élément(s) supprimé(s) (14.2 Mo) · libre 17.21 Go → 17.22 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-140-nerjeI (1.7 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-140/server/data/test-140.sqlite (10.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-140/server/data/test-trial-hub-269-1578361.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-140/server/data/test-trial-hub-269-1607044.sqlite (968 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-140 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimé : /tmp/c140.txt, notes de cette session (31 Ko)
