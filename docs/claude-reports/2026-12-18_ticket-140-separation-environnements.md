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
