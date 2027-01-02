# Exploitation de DIG! — sauvegardes, restauration, déploiement

La production tourne directement depuis `/home/ubuntu/Dig` (service `dig`, Node, port 3000, nginx
pour `dig.lodygames.com` et `dig.lodylands.com`). La base des joueurs est
`server/data/dig.sqlite` (mode WAL).

## Sauvegardes

```bash
npm run backup                          # sauvegarde immédiate, vérifiée
node scripts/backup-db.js --label avant-migration
```

- **Méthode :** API backup de SQLite (`better-sqlite3`), en lecture seule sur la base. Elle est cohérente même pendant que le jeu écrit, et le service n'est pas arrêté.
- **Vérification de chaque sauvegarde :** `PRAGMA integrity_check` et nombre de lignes par table. Une copie invalide est supprimée et le script sort en erreur (code 1).
- **Fichiers produits :**
  - `~/backups/dig/dig-AAAAMMJJ-HHMMSS[-label].sqlite`, en mode 600 ;
  - le manifeste `.json` associé (sha256, taille, compteurs, durée).
- **Rétention :** 14 jours (`DIG_BACKUP_RETENTION_DAYS`). Les 3 plus récentes (`DIG_BACKUP_KEEP_MIN`) sont toujours conservées, et seuls les fichiers `dig-*.sqlite` sont concernés.
- **Copie hors machine :** optionnelle, via `DIG_BACKUP_OFFSITE_CMD`. Cette commande reçoit le chemin de la sauvegarde et celui du manifeste. Elle est désactivée par défaut. Pour S3, voir plus bas.

### Sauvegarde quotidienne (timer systemd)

```bash
sudo cp deploy/systemd/dig-backup.service deploy/systemd/dig-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dig-backup.timer
sudo systemctl start dig-backup.service        # premier passage immédiat
journalctl -u dig-backup -n 5                  # « [backup] OK … intégrité ok »
systemctl list-timers dig-backup.timer
```

### Copie hors machine vers S3 (ticket #13)

`scripts/offsite-s3.sh` envoie chaque sauvegarde et son manifeste dans un bucket S3 privé, avec chiffrement SSE-S3 et sha256 contrôlé par S3 à la réception. Il relit ensuite l'objet (`head-object` : taille, chiffrement, sha256). En cas d'échec, `backup-db.js` sort en erreur et `dig-backup.service` passe en échec (`systemctl --failed`). La sauvegarde locale est toujours conservée.

1. **Ressources AWS** (propriétaire, avec des droits d'administration, par exemple dans AWS CloudShell, jamais sur le serveur) :
   `bash deploy/aws/setup-s3.sh dig-backups-<id-compte> <id-instance> us-east-1`.
   Ce script crée un bucket privé (accès public bloqué, SSE-S3, versionnement, expiration à 30 jours, HTTPS obligatoire), puis le rôle d'instance `dig-backup-ec2`. Ce rôle est limité à `PutObject`/`GetObject` sur `backups/*` et à `ListBucket` sur ce préfixe. Aucune clé d'accès n'est créée.
   Bucket déjà créé à la main dans la console : le contrôler d'abord, **en lecture seule**, avec
   `bash deploy/aws/check-s3.sh <bucket> us-east-1` (région, accès public bloqué, SSE-S3, versionnement, expiration 30 jours sur `backups/`). `setup-s3.sh` ne recrée pas un bucket existant : il en corrige seulement les réglages.
2. **Serveur** : installer l'AWS CLI v2, puis vérifier `aws sts get-caller-identity` (doit afficher le rôle `dig-backup-ec2`).
   Installée le 05/11/2026 (#36) **pour l'utilisateur `ubuntu` seulement, sans sudo** : `/home/ubuntu/.local/bin/aws` (installateur officiel, signature PGP vérifiée, empreinte `FB5D B77F D5C1 18B8 0511 ADA8 A631 0ACC 4672 475C`). Mise à jour : même procédure avec `./aws/install -i ~/.local/aws-cli -b ~/.local/bin --update`. Ce chemin n'est pas dans le `PATH` de systemd : le drop-in ci-dessous le donne dans `AWS_CLI`.
   Le rôle ne lit **pas** la configuration du bucket (moindre privilège) : `check-s3.sh` répond « bucket inaccessible » sur le serveur, c'est normal. Le lancer dans CloudShell.
3. **Brancher la copie** (outil installé dans `/opt/dig-backup`) :

```bash
cd /home/ubuntu/Dig
sudo install -m 755 scripts/offsite-s3.sh /opt/dig-backup/offsite-s3.sh
sudo install -m 644 scripts/backup-db.js /opt/dig-backup/backup-db.js   # version avec le journal offsite.log (#36)
sudo mkdir -p /etc/systemd/system/dig-backup.service.d
sudo tee /etc/systemd/system/dig-backup.service.d/offsite.conf >/dev/null <<'CONF'
[Service]
Environment=DIG_S3_BUCKET=lodygames-dig-bucket
Environment=AWS_REGION=us-east-1
Environment=AWS_CLI=/home/ubuntu/.local/bin/aws
Environment=DIG_BACKUP_OFFSITE_CMD=/opt/dig-backup/offsite-s3.sh
CONF
sudo systemctl daemon-reload && sudo systemctl start dig-backup.service
journalctl -u dig-backup -n 10      # « [offsite-s3] ok s3://… » puis « hors machine : ok »
```

4. **Test de restauration depuis S3, sur une copie isolée** (ticket #36) :

```bash
PATH=$HOME/.local/bin:$PATH DIG_S3_BUCKET=lodygames-dig-bucket AWS_REGION=us-east-1 bash scripts/restore-from-s3.sh latest
# ou une sauvegarde précise : … restore-from-s3.sh dig-AAAAMMJJ-HHMMSS-daily.sqlite
# « [restore] OK … N tables / M lignes » puis « [restore-s3] ok s3://… → copie isolée vérifiée »
```

   Le script télécharge la sauvegarde et son manifeste dans un dossier temporaire neuf (`mktemp`, droits 700), contrôle le sha256 (checksum S3 au téléchargement, métadonnée enregistrée à l'envoi, manifeste), puis la restaure avec `restore-db.js` sur une base neuve de ce dossier (`integrity_check` + compteurs par table). La base du jeu n'est ni lue ni écrite. Le dossier est supprimé à la fin, sauf avec `DIG_S3_KEEP=1` (pour comparer les compteurs ; à supprimer ensuite). Le rôle `dig-backup-ec2` suffit (`GetObject` + `ListBucket` sur `backups/`).

5. **Journal des envois** : chaque tentative est ajoutée à `~/backups/dig/offsite.log`, une ligne JSON par sauvegarde (`at`, `file`, `result` = `ok` ou `échec (code N)`, `duration_ms`). Dernières tentatives : `tail -n 5 ~/backups/dig/offsite.log`. Un échec fait aussi échouer `dig-backup.service` (`systemctl --failed`) ; le détail est dans `journalctl -u dig-backup`.

**Retour arrière :** supprimer `offsite.conf`, puis `daemon-reload`. Les sauvegardes locales ne changent pas.

## Restauration

```bash
# 1. Vérifier une sauvegarde sur une COPIE (sans risque, à faire régulièrement)
node scripts/restore-db.js ~/backups/dig/dig-….sqlite --target /tmp/dig-restore-check.sqlite

# 2. Restaurer la base du jeu (perte des parties jouées depuis la sauvegarde !)
sudo systemctl stop dig
node scripts/restore-db.js ~/backups/dig/dig-….sqlite --live
sudo systemctl start dig && curl -fsS http://127.0.0.1:3000/health
```

Garde-fous du script :
- il vérifie le sha256 du manifeste et l'intégrité de la sauvegarde ;
- il **refuse `--live` tant que le service est actif** ;
- il sauvegarde d'abord la base remplacée (label `pre-restore`) ;
- il écrit dans un fichier temporaire vérifié, puis fait un remplacement atomique.

## Déploiement réversible

```bash
cd /home/ubuntu/Dig
npm run deploy -- --dry-run     # contrôles seulement
npm run deploy                  # déploie origin/main
```

`scripts/deploy.sh` remplace `~/update-dig.sh`. Il enchaîne :
1. Un verrou, pour qu'il n'y ait qu'un seul déploiement à la fois.
2. Des contrôles : arbre propre, branche `main`, avance rapide possible.
3. Une **sauvegarde vérifiée obligatoire** de la base. Le déploiement est annulé si elle échoue.
4. `git merge --ff-only`.
5. `npm ci --omit=dev`, seulement si `package-lock.json` a changé.
6. `sudo systemctl restart dig`.
7. Un contrôle `/health` et `/api/version`, qui doit annoncer le nouveau SHA.
8. En cas d'échec : **retour automatique au SHA précédent** (code et dépendances), redémarrage et nouveau contrôle.

**La base n'est jamais restaurée automatiquement**, car des parties ont pu être jouées entre-temps. La commande de restauration de la sauvegarde pré-déploiement est affichée.

Journal : `~/backups/dig/deploy.log`.

### Premier déploiement avec ce script

Tant que `scripts/deploy.sh` n'est pas encore dans `/home/ubuntu/Dig`, on le lance depuis un clone à jour de `main` :

```bash
git clone -q https://github.com/ReC82/Dig /tmp/dig-deploy && cd /tmp/dig-deploy && npm ci --omit=dev
APP_DIR=/home/ubuntu/Dig bash scripts/deploy.sh --dry-run
APP_DIR=/home/ubuntu/Dig bash scripts/deploy.sh
rm -rf /tmp/dig-deploy
```

Pour les déploiements suivants : `cd /home/ubuntu/Dig && npm run deploy`.

## Secrets, sessions et HTTP (ticket #12)

En production (`NODE_ENV=production`), le serveur **refuse de démarrer** si `SESSION_SECRET` est absent, fait moins de 32 caractères ou vaut l'ancienne valeur par défaut publiée dans le dépôt. Le secret est fourni par un `EnvironmentFile` systemd (`/etc/dig/dig.env`, root, mode 600 : systemd le lit en root avant de lancer Node), jamais dans le dépôt ni dans `dig.service`.

Installation, **avant** de déployer une version qui contient ce changement :

```bash
sudo install -d -m 700 -o root -g root /etc/dig
sudo install -m 600 -o root -g root /dev/null /etc/dig/dig.env
# Génère le secret sans l'afficher. ADMIN_SECRET est facultatif (voir ci-dessous).
printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 48)" | sudo tee /etc/dig/dig.env >/dev/null
sudo install -D -m 644 deploy/systemd/dig.service.d/secrets.conf /etc/systemd/system/dig.service.d/secrets.conf
sudo systemctl daemon-reload
sudo systemctl show dig -p EnvironmentFiles     # doit citer /etc/dig/dig.env
```

- **Effet sur les joueurs :** le nouveau secret invalide les cookies de session existants ; chaque joueur connecté devra se reconnecter une fois (ses sauvegardes cloud et son classement sont intacts). Les anciens fichiers de `server/data/sessions/` deviennent inutilisables et sont purgés automatiquement à expiration ; on peut aussi les supprimer après le redémarrage.
- **`ADMIN_SECRET` :** décision séparée. Absent ou plus court que 32 caractères, l'API admin répond 503 (panel désactivé, état actuel). Pour l'activer : `printf 'ADMIN_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a /etc/dig/dig.env >/dev/null`, puis redémarrer. La comparaison du jeton est en temps constant.
- **Réseau :** Node écoute sur `127.0.0.1` (variable `HOST`) ; seul nginx, sur la même machine, le joint. `trust proxy` vaut `loopback` (variable `TRUST_PROXY`) : `req.secure` et `req.ip` reflètent le client réel transmis par nginx (`X-Forwarded-Proto`, `X-Forwarded-For`, déjà configurés).
- **Cookie de session :** `Secure` (HTTPS uniquement), `HttpOnly`, `SameSite=Lax`, 7 jours. Variable `COOKIE_SECURE=auto|true|false` pour un usage hors production.
- **En-têtes :** `X-Powered-By` supprimé ; `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, CSP minimale (`frame-ancestors`, `base-uri`, `object-src`, `form-action`) et HSTS (180 jours, sur HTTPS uniquement).

Vérifications après déploiement :

```bash
curl -sI https://dig.lodygames.com/ | grep -i -E 'strict-transport|x-frame|x-powered'   # HSTS + X-Frame, pas de X-Powered-By
ss -ltnp | grep ':3000'                                                                  # 127.0.0.1:3000 seulement
```

Retour arrière : `npm run deploy` vers le SHA précédent (ou `scripts/deploy.sh` le fait seul si le contrôle de santé échoue). Le drop-in peut rester en place : l'ancienne version ignore `SESSION_SECRET` (elle l'utilisait déjà s'il était défini).

## Limitation de débit et API legacy (ticket #14)

Compteurs en mémoire dans Node (remis à zéro au redémarrage), par IP réelle du client (`trust proxy` loopback, voir ci-dessus) :

| Route | Limite par défaut | Variable | Ce qui compte |
|---|---|---|---|
| `POST /api/login` | 10 / minute / IP | `RATE_LOGIN_MAX` | les **échecs** seulement (une connexion réussie ne compte pas) |
| `POST /api/register` | 10 / 15 minutes / IP | `RATE_REGISTER_MAX` | toutes les tentatives |
| `POST /api/me/save` | 30 / minute / **compte** (IP si non connecté) | `RATE_SAVE_MAX` | toutes les sauvegardes cloud (le jeu en envoie ≤ 5/min) |

Au-delà : réponse `429` JSON `{ "error": "Trop de tentatives. Réessayez dans N s.", "retryAfter": N }` avec `Retry-After` et `RateLimit` (draft-7). Le jeu affiche le message à la connexion/inscription ; une sauvegarde cloud refusée est ignorée silencieusement (la suivante passe, la sauvegarde locale n'est pas affectée). `RATE_LIMIT=off` désactive tout (diagnostic uniquement).

L'ancienne API anonyme `/api/players/register` et `/api/players/:token/save` (GET/POST/DELETE) est **supprimée** : elle répond `404`, comme toute route `/api/*` inconnue (`{"error":"Route inconnue."}`). Les tables `players`, `player_saves`, `save_events` restent en base (vides en production, aucune migration).

Vérification après déploiement (depuis n'importe quel poste) :

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://dig.lodygames.com/api/players/00000000-0000-4000-8000-000000000000/save   # 404
for i in $(seq 1 11); do curl -s -o /dev/null -w '%{http_code} ' -H 'Content-Type: application/json' \
  -d '{"username":"compte-inexistant","password":"mauvais-mdp"}' https://dig.lodygames.com/api/login; done; echo   # 401 ×10 puis 429
```

(Ce second test bloque les connexions **de votre IP** pendant une minute.)

## E-mails de compte : vérification et mot de passe oublié (ticket #28)

Désactivés tant que le SMTP n'est pas configuré (le jeu fonctionne alors comme avant ; seul le
changement de mot de passe, qui n'envoie rien, est proposé). Ce SMTP est **distinct** de celui de
DIGORCH (rapports de l'orchestrateur).

### Configuration : `scripts/dig-smtp-config.sh` (ticket #43)

```
sudo bash /home/ubuntu/Dig/scripts/dig-smtp-config.sh          # configurer / reconfigurer
sudo bash /home/ubuntu/Dig/scripts/dig-smtp-config.sh --test   # contrôler + e-mail de test
sudo bash /home/ubuntu/Dig/scripts/dig-smtp-config.sh --off    # désactiver (retour arrière)
```

Le script demande le serveur, le port (587 = STARTTLS, 465 = TLS direct), l'identifiant, le
**mot de passe (saisie sans écho)**, l'adresse d'expédition, une adresse de réponse facultative et
l'adresse publique du jeu. Puis :

1. il teste la connexion et l'authentification SMTP **sans rien modifier** (échec → rien n'est écrit) ;
2. il affiche les enregistrements SPF et DMARC du domaine d'expédition (DKIM : voir l'e-mail reçu) ;
3. il sauvegarde `/etc/dig/dig.env` (`dig.env.avant-smtp-AAAAMMJJ-HHMMSS`), écrit les variables
   `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_REPLY_TO`,
   `PUBLIC_BASE_URL` (valeurs entre apostrophes = littérales pour systemd ; root, 600) et redémarre le jeu ;
4. il contrôle le journal (`[mail] e-mails de compte actifs …, limites …` puis
   `[mail] connexion SMTP vérifiée`), `/api/me` → `"mail":true`, la connexion classique, et
   envoie un e-mail de test à l'adresse indiquée ;
5. au moindre échec après l'écriture : **retour automatique** à l'ancienne configuration et redémarrage.

Aucun secret n'est affiché, journalisé ou passé en argument : les contrôles
(`scripts/mail-check.js`) reçoivent la configuration sur leur entrée standard et réduisent les
erreurs à leur code (`EAUTH 535` = identifiants refusés, `ECONNECTION`/`ETIMEDOUT` = serveur
ou port injoignable, souvent le port 25 bloqué par AWS). Mot de passe contenant une apostrophe :
non pris en charge (en choisir un autre).

Retour arrière manuel : `sudo bash …/dig-smtp-config.sh --off`, ou
`sudo cp -p /etc/dig/dig.env.avant-smtp-… /etc/dig/dig.env && sudo systemctl restart dig`.

Journal : `journalctl -u dig | grep '\[mail\]'` (jamais le mot de passe ni l'identifiant).
Limites : `RATE_MAIL_MAX` (5 envois / IP / 15 min), `RATE_TOKEN_MAX` (20 liens refusés / IP / 15 min),
plus 1 envoi par compte et par type toutes les 60 s ; elles figurent dans la ligne de démarrage
`[mail] e-mails de compte actifs`. Le script refuse d'activer les e-mails si `RATE_LIMIT=off`.
Comparatif Auth0 et choix : `docs/AUTH-COMPARATIF.md`.

## Connexion Google via Auth0 Free (ticket #28)

**Désactivée par défaut** (`SOCIAL_LOGIN` absent ou `off`) : aucune route `/api/auth/social/*`,
aucun bouton, aucun appel à Auth0. La table `user_identities` reste vide. Le mot de passe
reste toujours valable, même pour un compte lié.

Mode `link` : un joueur **existant** lie son compte Google dans Paramètres → Compte. Il confirme
d'abord son mot de passe, puis se connecte à Google. Ensuite, « Continuer avec Google » le
connecte. Ce mode ne crée aucun compte « Google seul » et ne fait aucune liaison sur la seule
égalité des adresses e-mail.

### Mise en service par le propriétaire (≈ 20 min, gratuit)

1. **Auth0** (https://auth0.com, offre Free) :
   - créer le tenant en **région EU** (domaine `…eu.auth0.com`) ;
   - activer la **MFA** du compte administrateur.
2. **Auth0 → Applications → Create Application** : « DIG! », type **Regular Web Application**.
   Dans *Settings* :
   - **Allowed Callback URLs** :
     `https://dig.lodygames.com/api/auth/social/callback, https://dig.lodylands.com/api/auth/social/callback`
   - Noter **Domain**, **Client ID** et **Client Secret**.
   - Laisser les autres champs vides. Les valeurs par défaut conviennent : signature RS256,
     authentification du client par secret.
3. **Google Cloud** (https://console.cloud.google.com) :
   - créer un projet « DIG » ;
   - *Écran de consentement OAuth* : type Externe, nom « DIG! », e-mail d'assistance, statut
     **Test**, ton adresse Gmail en *utilisateur test* ;
   - *Identifiants → Créer un ID client OAuth → Application Web* :
     - origine JavaScript : `https://<domaine Auth0>` ;
     - URI de redirection : `https://<domaine Auth0>/login/callback`.
   - Noter l'ID client et le secret Google.
4. **Auth0 → Authentication → Social → Google / Gmail** :
   - coller l'ID client et le secret Google ;
   - garder seulement les attributs de base (email, profile) ;
   - dans *Applications*, activer la connexion pour « DIG! » uniquement.
   - Dans **Database → Username-Password-Authentication → Applications**, désactiver « DIG! » :
     les mots de passe restent gérés par DIG!.
5. **Serveur** : ajouter dans `/etc/dig/dig.env` (une variable par ligne), puis
   `sudo systemctl restart dig` :

   ```
   SOCIAL_LOGIN=link
   SOCIAL_LOGIN_USERS=<ton nom d'utilisateur DIG!>
   AUTH0_DOMAIN=<domaine>.eu.auth0.com
   AUTH0_CLIENT_ID=…
   AUTH0_CLIENT_SECRET=…
   ```

   Contrôle :
   - `journalctl -u dig --since -2min | grep social` → `connexion Google : mode link (1 compte(s) autorisé(s))` ;
   - un message `désactivée : …` indique le réglage manquant.

`SOCIAL_LOGIN_USERS` limite la liaison et la connexion Google aux comptes listés : c'est la phase
de recette du propriétaire. Une fois la recette faite, retirer la ligne pour ouvrir la liaison à
tous. Le bouton « Continuer avec Google » apparaît alors pour tous sur l'écran de connexion. Le
passage du consentement Google en « Production » se fait dans la console Google.

Autres variables : `AUTH0_CONNECTION` (défaut `google-oauth2`), `SOCIAL_ORIGINS` (défaut : les deux
domaines du jeu) et `RATE_SOCIAL_MAX` (30 départs/retours par IP et par 15 min).
`OIDC_ISSUER` sert aux tests uniquement et est refusé en production.

**Retour arrière** : `SOCIAL_LOGIN=off` (ou supprimer la ligne), puis `sudo systemctl restart dig`.
Les joueurs se connectent alors par mot de passe, comme avant. Les liaisons restent en base sans
effet et resservent à la réactivation.

**Journal** :
- `user_events` reçoit `social_linked`, `social_login` et `social_unlinked` ;
- les refus sont journalisés (`journalctl -u dig | grep '\[social\]'`) sans jeton ;
- si le SMTP est configuré, chaque liaison ou retrait est notifié à l'adresse du compte.


## Compte X lié et statut social (ticket #51)

**Désactivé par défaut** (`X_LINK` absent ou `off`) : aucune route `/api/x/*`, aucun appel à X.
Paramètres → Compte affiche « Compte X : non disponible pour le moment ». Les tables
`user_x_links`, `x_link_history` et `x_reward_claims` restent vides.

Mode `link` : un joueur connecté clique « Lier mon compte X », se connecte chez X (OAuth 2.0 +
PKCE, portées `users.read tweet.read`), et revient avec le statut « 𝕏 @nom · vérifié ». DIG! lit
une seule fois `GET /2/users/me` (identifiant, nom, date de création du compte X), **révoque le
jeton aussitôt** et n'en garde aucun. DIG! ne publie jamais rien. Règles : un compte X par compte
DIG! et inversement ; un compte X retiré ne peut pas être lié à un autre compte DIG! avant 30 jours ;
un compte DIG! ne peut pas changer de compte X avant 7 jours.

**Récompense hebdomadaire : verrouillée dans le code** (`REWARD_ENABLED = false` dans
`server/xLink.js`, aucune route, aucun crédit). Aucune variable ne l'ouvre : décision du
propriétaire requise (rapport #51 — les règles X interdisent depuis janvier 2026 de récompenser
la publication par des points).

### Mise en service par le propriétaire (si décidé)

1. https://developer.x.com → projet + application, **User authentication settings** : OAuth 2.0,
   type **Web App (confidential client)**, permissions **Read**.
   - Callback URI : `https://dig.lodygames.com/api/x/callback` et `https://dig.lodylands.com/api/x/callback`
   - Website URL : `https://dig.lodygames.com`
   - Noter le **Client ID** et le **Client Secret** OAuth 2.0.
   - Coût : la liaison fait une lecture `users/me` par joueur (paiement à l'usage, ordre du
     centime) ; vérifier le crédit du compte développeur.
2. Ajouter dans `/etc/dig/dig.env`, puis `sudo systemctl restart dig` :

   ```
   X_LINK=link
   X_LINK_USERS=<ton nom d'utilisateur DIG!>
   X_CLIENT_ID=…
   X_CLIENT_SECRET=…
   ```

   Contrôle : `journalctl -u dig --since -2min | grep '\[x\]'` → `liaison de compte X : mode link`.
3. Après recette, retirer `X_LINK_USERS` pour ouvrir à tous.

Autres variables : `X_ORIGINS` (défaut : les deux domaines du jeu) ; `X_OAUTH_BASE` / `X_API_BASE`
pour les tests uniquement, refusées en production. Limite : `RATE_SOCIAL_MAX` (partagée avec Google).

**Retour arrière** : `X_LINK=off` (ou supprimer la ligne) puis `sudo systemctl restart dig`. Les
liaisons restent en base sans effet. **Journal** : `user_events` reçoit `x_linked`,
`x_unlinked`, `x_link_refused` (raison) ; `x_link_history` garde chaque liaison et sa fin.

## Compte Discord lié + 1 fragment de bienvenue (ticket #104)

**Fermé par défaut** (`DISCORD_LINKING_ENABLED` absent ou `off`) : Profil → « Comptes liés »
affiche « 🎮 Discord — Non lié · La liaison avec Discord arrive bientôt », sans bouton ; les routes
`/api/discord/link/start` et `/api/discord/callback` répondent 404 ; aucun appel à Discord.

Ouvert : un joueur **déjà connecté** clique « Lier mon compte Discord », accepte sur la page officielle
de Discord (OAuth2 code + PKCE + `state` à usage unique, scope **`identify` seul** : ni e-mail, ni
serveurs, ni messages, ni bot), et revient sur DIG! avec « Discord lié : <nom> ». DIG! lit une fois
`GET /users/@me`, **révoque le jeton aussitôt** et n'en garde aucun. Clé = identifiant Discord
permanent ; le pseudo ne sert qu'à l'affichage (« Actualiser mon pseudo Discord »). Aucun compte
créé, aucune connexion « avec Discord », aucune fusion, aucun lien avec le parrainage (#99).

Fragment de bienvenue : **1 par défaut, une seule fois à vie par compte DIG! ET par compte
Discord** (table `discord_link_rewards`, deux contraintes d'unicité), versé dans la partie par
`POST /api/me/discord/collect` (transaction, rejeu sans effet). Pas de fragment (droit non consommé)
si le compte Discord a moins de 7 jours (date lue dans l'identifiant), si les récompenses sont coupées
ou si le plafond de 50 fragments / 24 h (tous joueurs) est atteint. Retrait : mot de passe DIG!
exigé ; fragment et historique conservés ; une nouvelle liaison ne redonne rien. Un Discord retiré ne
peut pas être lié à un autre compte DIG! avant 30 jours ; un compte DIG! ne change pas de Discord
avant 7 jours.

Admin → Bêta fermée → « 🎮 Liaison Discord » : état de la configuration (sans secret) et adresses de
retour exactes, pause immédiate, fragment actif/coupé, montant (0–10), âge minimal (0–365 j), plafond
24 h (0–1000), 100 dernières liaisons (ID technique), tentatives et refus, retrait en cas d'abus
(un fragment pas encore versé est annulé ; un fragment versé n'est jamais retiré). Réglages journalisés.

### Mise en service par le propriétaire (≈ 5 min, gratuit)

1. https://discord.com/developers/applications → **New Application** (nom : DIG!) → onglet
   **OAuth2** :
   - **Redirects** → ajouter exactement `https://dig.lodygames.com/api/discord/callback` et
     `https://dig.lodylands.com/api/discord/callback` → **Save Changes** ;
   - laisser **Public Client** désactivé ; aucun bot, aucun serveur Discord nécessaire ;
   - copier le **Client ID** ; **Reset Secret** → copier le **Client Secret** (affiché une fois).
2. Sur le serveur, sans afficher le secret :

   ```
   sudo cp -p /etc/dig/dig.env /etc/dig/dig.env.avant-discord-$(date +%Y%m%d-%H%M%S)
   read -rp 'Client ID Discord : ' ID; read -rsp 'Client Secret Discord : ' S; echo
   printf 'DISCORD_LINKING_ENABLED=on\nDISCORD_CLIENT_ID=%s\nDISCORD_CLIENT_SECRET=%s\n' "$ID" "$S" | sudo tee -a /etc/dig/dig.env >/dev/null
   unset ID S
   sudo systemctl restart dig
   journalctl -u dig --since -2min | grep '\[discord\]'   # → « liaison de compte Discord ouverte »
   ```

   Pour un essai réservé à ton compte d'abord : ajouter aussi `DISCORD_LINK_USERS=<ton pseudo DIG!>`
   (les autres voient « bientôt »), puis retirer la ligne après recette.
3. Admin → Bêta fermée → « 🎮 Liaison Discord » doit afficher « 🟢 Liaison ouverte » et les deux
   adresses de retour ci-dessus.

Autres variables : `DISCORD_ORIGINS` (défaut : les deux domaines du jeu, https seulement en
production) ; `DISCORD_PKCE=off` (secours si Discord refusait PKCE) ; `DISCORD_OAUTH_BASE` /
`DISCORD_API_BASE` pour les tests uniquement, refusées en production. Limite : `RATE_SOCIAL_MAX`.

**Retour arrière** : décocher « Liaison Discord ouverte » dans l'admin (immédiat), ou
`DISCORD_LINKING_ENABLED=off` puis `sudo systemctl restart dig`. Les liaisons restent en base sans
effet ; le retrait reste possible. **Journaux** : `discord_link_attempts` (tentatives, refus, raison),
`discord_link_history`, `discord_link_audit` (réglages, versements), `user_events`
(`discord_linked`, `discord_unlinked`, `discord_link_refused`, `discord_fragment_delivered`).

## Rejouer un test avec le même compte (ticket #75)

Admin → Économie & joueurs → fiche du joueur → **🧪 Essais de test** :

- **Recommencer un test à zéro** : aperçu serveur (impact, révision), motif obligatoire et pseudo exact à saisir.
  Une seule transaction : instantané complet archivé (`player_test_runs`, empreinte SHA-256, non modifiable,
  non supprimable), puis état d'une inscription neuve (sauvegarde, classement de la saison active, suivis
  profondeur / clics, score de risque, badges, collection serveur, événements, gemmes, ligue de départ). Les
  journaux (`anticheat_logs`, `security_events`, `antibot_save_samples`, `user_events`, `gem_ledger`) ne sont
  jamais effacés ; une copie bornée de ceux de l'essai est jointe à l'instantané (le journal de sécurité est purgé
  à 90 jours). Saisons clôturées, points de récompense, commandes, compte, invitation : intacts.
- Les pages ouvertes du joueur (onglets, PWA, autres appareils) perdent la main (« Progression réinitialisée par
  l'équipe ») et doivent recharger ; une sauvegarde d'un ancien onglet ou d'un client sans révision est refusée.
- **Restaurer…** sur un essai archivé : aperçu des différences, l'essai en cours est archivé d'abord (rien n'est
  détruit) ; classement et suivis restaurés seulement si l'instantané date de la saison active.
- **Exporter CSV / JSON complet** : statistiques comparables par essai (JSON : instantanés inclus).
- Journal `player_test_run_audit` en ajout seul, chaîné par empreinte ; son état est affiché sous l'historique.
- « Réinitialisation saisonnière partielle » (ancien « reset saisonnier ») : sauvegarde seule, le classement et
  l'anti-bot ne changent pas ; un instantané est désormais archivé avant.
- Le bouton joueur « Réinitialiser la partie » (Paramètres du jeu) n'est **pas** un reset de test : il vide la
  progression locale mais garde les compteurs de saison, et le classement serveur reste inchangé.

## Compte de recette LODYNOOB (ticket #270)

Ce seul compte a dans **Paramètres → « Réinitialiser ma partie de test »** un bouton qui remet SA partie dans l'état d'une inscription
neuve : pseudo exact et mot de passe demandés, instantané complet d'abord, une seule transaction. Code : `server/qaAccount.js`.

- **Droit** : table `qa_accounts`, inscrite une fois au démarrage pour l'empreinte « identifiant | pseudo | date d'inscription » vérifiée.
  Un compte recréé n'en hérite pas. Le retirer : supprimer la ligne `qa_accounts` ; il n'est jamais réinscrit.
- **Effacé** : toutes les tables de progression (inventaire calculé sur le schéma). **Gardé** : liste `KEEP`, avec la raison de chaque table.
- **Compte hors classement** : ni rang, ni lot, ni point ; introuvable par les autres. Amis, compagnies, confréries, échanges, duels, dons aux
  monuments et commandes sont refusés (403 `qa_account`). Œufs numérotés à part (`synthetic = 2`) sans entamer l'édition ; stock commun de la
  boutique inchangé. Ces parcours sociaux se testent donc avec deux autres comptes, ou avec les Essais rapides.
- **Restaurer** : fiche du joueur → 🧪 Essais de test → Restaurer (toutes les tables reviennent).
- **Nouvelle table liée à un joueur** (tout ticket) : `test/qa-reset-270.test.js` échoue tant qu'elle n'est pas rangée. Progression → ajouter son
  nom à `test/fixtures/qa-reset-tables-270.json` ; compte, preuve ou donnée commune → `KEEP` ; autre colonne que `user_id` → `CUSTOM`.
  Nouvelle action tournée vers un autre joueur → `SOCIAL_WRITES` ; nouvelle liste ou recherche de joueurs → `db.NOT_QA(colonne)`.

## Tests

```bash
npm ci          # une fois (installe aussi les dépendances de développement)
npm run check   # syntaxe de tous les fichiers .js suivis par git (un seul processus, #190)
node scripts/validate.js   # tests proportionnés au risque + preuve réutilisable (#190, voir plus bas)
npm test        # test/*.test.js, y compris les 62 contrôles historiques de server/test-season.js
npm test -- test/x.test.js test/y.test.js   # seulement certains fichiers, même nettoyage
```

**Dossiers temporaires (ticket #128)** : `npm test` passe par `scripts/run-tests.js`, qui crée un
dossier privé par exécution (`$TMPDIR/dig-testrun-XXXXXX`), y fait pointer `TMPDIR` pour les
tests et les serveurs de test qu'ils lancent, puis le supprime à la fin — réussite, échec ou
interruption (Ctrl-C, SIGTERM). Deux sessions concurrentes ont chacune leur dossier et ne touchent
jamais celui de l'autre. Les fichiers de test créent leurs dossiers avec `makeTmpDir()`
(`test/helpers/tmp-dir.js`), supprimés à la sortie du processus même quand on lance un fichier
seul avec `node --test`. `DIG_TEST_KEEP_TMP=1 npm test` conserve le dossier pour un diagnostic
(chemin affiché ; à supprimer ensuite à la main). Garde-fous : `test/test-tmp-hygiene-128.test.js`.
Avant #128, environ 25 dossiers `/tmp/dig-*` (≈ 36 Mo) restaient après chaque `npm test`.
Les scripts manuels `test/e2e/*.e2e.js` écrivent leurs captures dans `OUT`/`SHOTS` (défaut
`/tmp`) : donner un dossier de session (`scripts/storage-hygiene.js scratch <ticket>`, voir
« Hygiène du stockage » ci-dessous), supprimé par l'étape de fin de ticket.

Les tests n'utilisent que des bases et des dossiers de sessions temporaires (`DB_FILE` et `SESSIONS_DIR` pointent dans `os.tmpdir()`) et des ports 3105 à 3117 (dont 3111 pour `test/security.test.js`, serveur en `NODE_ENV=production`, et 3112 pour `test/rate-limit.test.js`). Ils ne touchent jamais au service `dig`, au port 3000, à `server/data/dig.sqlite` ni à `server/data/sessions/`. Ils ne laissent ni base ni fichier `-wal` / `-shm`. Durée : environ 1 min.

Ports surchargeables si l'un est occupé : variables `DIG_TEST_PORT_*` en tête de chaque fichier de `test/`.

**Intégration continue** : `.github/workflows/ci.yml` (GitHub Actions, Node 22) à chaque push, PR vers `main`/`develop`, chaque nuit et à la demande — plan → contrôle rapide → suite complète répartie → « Verdict », voir « Validation proportionnée au risque » ci-dessous. Résultats : onglet *Actions* du dépôt. Aucun secret n'est nécessaire.

## Validation proportionnée au risque (ticket #190)

Avant #190 (mesures des journaux DIGORCH des 24–25/12/2026, `scripts/session-timeline.js`) : chaque livraison
lançait 3 à 6 suites complètes locales (branche, develop, release, HOME isolé ; 12 à 16 min chacune sur la
machine partagée à 2 vCPU) et 3 runs CI identiques (branche, develop, main ; 7 à 10 min chacun) : 30 à 75 min
de suites par session de 50 à 107 min, quelle que soit la taille du changement.

```bash
node scripts/validate.js            # plan auto (diff vs origin/develop) → tests du profil, preuve si vert
node scripts/validate.js --plan     # profil, raisons, fichiers de test, preuve réutilisable — ne lance rien
node scripts/validate.js --full     # suite complète imposée
node scripts/validate.js --status   # validations en cours sur la machine : profil, n/total, écoulé, ETA
node scripts/test-plan.js --files a.js,b.css --json    # plan d'une liste de fichiers (sans git)
node scripts/test-proof.js list     # preuves enregistrées (arbre, profil, n verts, durée)
node scripts/session-timeline.js ~/.local/state/dig-orch/sessions/<session>.jsonl [--now]   # où passe le temps
```

- **Profils** (`scripts/test-plan.js`, conservateur : inconnu, partagé, mélangé > 25 fichiers de code, test
  supprimé, module utilisé par du code critique → CRITIQUE) :
  | Profil | Fichiers | Local | CI |
  |---|---|---|---|
  | RAPIDE | CSS, HTML, images, `i18n.js`/locales, `server/content/*/*.json`, `CLAUDE.md` | tests qui citent les fichiers (+ i18n) | syntaxe + changelog + mêmes tests |
  | STANDARD | `server/<module>.js` non critique, `public/js`, `public/admin/*.js`, `tools/`, `scripts/` non critiques, tests | tests impactés (require directs/inverses, mentions, n° du ticket) + socle `CORE` | suite complète répartie |
  | CRITIQUE | auth/sessions, anti-triche/classement/saisons, monnaie/économie/boutiques/inventaire/œufs/VIP, `db.js`/`index.js`, npm, `.github/`, scripts de test/déploiement, `test/helpers` | suite complète | suite complète répartie |
  Rapports et docs `.md` (hors `CLAUDE.md`) sont inertes : aucun test.
- **Preuves** (`scripts/test-proof.js`, `~/.local/state/dig-tests/proofs/`) : enregistrées uniquement après
  une exécution verte ; clé = arbre Git du contenu réel (copie de travail comprise, index temporaire), empreinte
  de `package-lock.json`, Node majeur.mineur, plateforme, profil, HOME isolé ; 7 jours maximum. Réutilisées si
  le contenu est identique ou ne diffère que par des `.md` inertes. Supprimer le dossier `proofs/` = tout
  revalider (aucun autre effet).
- **HOME isolé** systématique (aucune clé IA, comme le runner GitHub) : une seule exécution couvre l'ancien
  « `HOME=$(mktemp -d) npm test` ». `npm test` reste disponible et inchangé (#128).
- **Avancement** : toutes les 60 s, ligne `tests PROFIL : n/total fichiers · écoulé · ETA · fichier en cours`,
  ETA = durées mesurées (`~/.local/state/dig-tests/timings.json`, à défaut `test/.timings.json`). Alerte au-delà
  de 15 min (ciblé) / 30 min (complet) : vérifier `uptime`, `free -m` avant de conclure.
- **CI** : `plan` (8 s) → `quick` (npm ci, syntaxe en un processus `scripts/check-syntax.js`, changelog #102,
  tests ciblés en RAPIDE) ∥ `shard` 1..4 (STANDARD/CRITIQUE : un runner isolé par part, répartition par
  durées) → `Verdict (PROFIL…)`, le check à lire. Preuve CI réutilisée : même arbre (ou `.md` seuls) déjà
  validé par un run dont les 4 parts ont réellement tourné et réussi → parts sautées, verdict
  « preuve réutilisée <sha> » + URL dans le résumé (cas de `main` après `develop`, de `develop` après la
  branche, d'un commit de rapport). Nuit (02:40 UTC, develop) et lancement manuel : toujours complets, sans
  réutilisation ; échec de nuit → `scripts/nightly-alert.sh` ouvre (ou commente) un seul ticket P0.
- **Syntaxe** : `npm run check` = `scripts/check-syntax.js` (≈ 1 s au lieu de ≈ 25 s : un seul processus ;
  tout fichier refusé est re-vérifié par `node --check`, verdict identique).
- **Retour arrière** : `git revert` du commit #190 (rétablit l'ancien `ci.yml` à job unique et `npm run check`) ;
  les sessions peuvent à tout moment utiliser `npm test` / `node scripts/validate.js --full`. Aucune donnée,
  aucun service, aucune infrastructure touchés.
- **Durées mesurées** : `test/.timings.json` (répartition CI) se régénère depuis
  `~/.local/state/dig-tests/timings.json` après une suite complète locale ; un fichier inconnu prend la médiane.

**Jeu de données de test** (`server/seed-test.js`) : `DB_FILE` est obligatoire et ne peut pas désigner `dig.sqlite` ; un `DB_FILE` présent seulement dans `.env` est ignoré. Le script refuse donc de tourner sur la base des joueurs.

```bash
DB_FILE=/tmp/dig-seed.sqlite node server/seed-test.js            # 8 joueurs fictifs
DB_FILE=/tmp/dig-seed.sqlite node server/seed-test.js --check    # classement
DB_FILE=/tmp/dig-seed.sqlite PORT=3101 node server/index.js      # serveur de test sur cette base
```

### Aucun e-mail réel depuis un test (#190, retour du propriétaire du 25/12/2026)

Incident démontré : le 25/12/2026 à 17:39:23 UTC, `node scripts/run-tests.js --test-reporter=…` (options sans
fichier, ancienne version du lanceur) a laissé `node --test` appliquer son motif par défaut `**/*-test.js` ; il a
exécuté `scripts/account-mail-test.js` avec le vrai HOME et un « DIG! — E-mail de test » réel est parti à
17:39:24 UTC vers l'adresse administrateur du SMTP partagé. Protections :

- `server/testMailGuard.js` : sous un exécuteur de tests (`NODE_TEST_CONTEXT` ou `DIG_TEST_RUN_DIR`, hérités par
  les serveurs de test), toute connexion SMTP (envoi **et** vérification) vers un hôte non local est refusée
  (`ETESTGUARD`) avant d'ouvrir la connexion — mailer dédié, SMTP partagé et e-mails de saison. Les faux SMTP
  locaux (127.0.0.1) des tests restent utilisables. Sans effet en production ni pour une commande manuelle.
- `scripts/account-mail-test.js` n'envoie rien sans `--send` explicite et refuse sous un exécuteur de tests.
- Le lanceur passe toujours la liste explicite `test/*.test.js` ; l'inventaire des fichiers hors `test/` captés
  par le motif par défaut de `node --test` est figé par `test/no-real-mail-190.test.js`.
- Ne jamais lancer `node --test` sans fichier à la racine du dépôt. Un essai d'envoi réel
  (`account-mail-test.js --send`, `mail-check.js --send`, `dig-smtp-config.sh --test`, `season-mail-test.js --send`)
  reste une commande **manuelle**, sur décision explicite du propriétaire.

### Tests indépendants de la date du jour (#234)

- Un scénario daté fixe sa propre date : `t.mock.timers.enable({ apis: ['Date'], now })` pour un test (ou `test.mock.timers…` en
  tête de fichier), ou `nowMs` fourni au module. SQLite (`datetime('now')`) et un serveur lancé par le test gardent l'heure réelle :
  pour eux, écrire des dates relatives à maintenant.
- Suite complète à des dates simulées, sur GitHub seulement : `gh workflow run calendar-tests.yml --ref <branche>
  -f dates='["2027-03-01 11:00"]'` (heures UTC). À lancer avant un changement de mois ou d'année chargé en événements. Ce run ne sert jamais
  de preuve de livraison (#190).

## Hygiène du stockage (ticket #138)

`scripts/storage-hygiene.js` — audit en lecture seule, nettoyage sûr et bilan de fin de ticket.
Sans `--apply`, rien n'est jamais supprimé (simulation).

```bash
node scripts/storage-hygiene.js audit             # inventaire (/tmp, worktrees, sauvegardes, digorch…)
node scripts/storage-hygiene.js audit --json      # détail élément par élément, avec la raison
node scripts/storage-hygiene.js clean             # simulation : ce qui serait supprimé
node scripts/storage-hygiene.js clean --apply     # nettoyage des résidus Dig établis
D=$(node scripts/storage-hygiene.js scratch 138)  # dossier temporaire de session : /tmp/dig-session-138-XXXXXX
node scripts/storage-hygiene.js end-ticket 138 [--apply] [--remove-worktree]   # étape de fin de ticket
```

**Ce qui est supprimable** (tout doit être vrai) :

- enfant direct de `/tmp`, appartenant à l'utilisateur courant, ni lien symbolique, ni nom caché,
  ni nom protégé (`dig-deploy.lock`, `claude-*`, `tmux-*`, `systemd-private-*`, `digorch*`…) ;
- **propriété Dig établie** : nom `dig…`, ou chemin écrit dans une *commande* d'une session Claude
  Dig (`~/.claude/projects/-home-ubuntu-Dig*/`), jamais cité par la transcription d'un autre
  projet, et modifié après cette première commande (un fichier seulement lu par Dig n'est pas à Dig) ;
- **inutilité établie** : rien modifié depuis 24 h (`--min-age-hours`), plus cité par une session
  Dig depuis 7 jours (`--recent-use-days`, protège les outils réutilisés comme `/tmp/pw121`,
  copie de playwright-core), aucun fichier ouvert ni répertoire courant d'un processus dedans ;
- worktree sous `~/dig-worktrees/` : propre (`git status` vide, donc rien de non suivi), commits
  intégrés dans `origin/develop` (`origin/main` pour `release-*`), non verrouillé, non utilisé ;
  jamais `develop` ni la production ; suppression par `git worktree remove` **sans** `--force`.

Le reste est **conservé et signalé** : propriété non établie (autres projets, fichiers cités par
plusieurs projets), récents, en cours d'utilisation. Le script ne supprime jamais de branche, de
sauvegarde, de rapport, de configuration, de fichier de `/home/ubuntu/Dig` ni de l'état de digorch ;
il ne suit aucun lien et revérifie chaque entrée juste avant de la supprimer. Il est idempotent :
une interruption (Ctrl-C, SIGTERM) arrête proprement entre deux éléments, et la relance termine.

**Fin de ticket** (`end-ticket <n>`) : supprime les dossiers `/tmp/dig-session-<n>-*` (pas ceux des
autres tickets), les bases de test `server/data/*.sqlite*` du worktree `ticket-<n>` (jamais la
production : le script s'arrête si le worktree est la production), les worktrees de release
intégrés, et avec `--remove-worktree` le worktree du ticket s'il est propre et intégré. Il signale
les serveurs de test encore à l'écoute (ports 3100–3999) sans les arrêter, et affiche un bilan
compact à copier dans le rapport.

**Rattrapage périodique proposé** : `audit` une fois par semaine (lecture seule) par une session
digorch ; aucun timer n'est installé par le dépôt (le nettoyage quotidien de secours reste celui de
knovelys#126, pour les `dig-testrun-*` laissés par un `kill -9`).

## Barème accessible : retour arrière des prix (ticket #134)

La décision `issue134-accessible-prices-2026-12-26` (`server/accessiblePrices134.js`) écrit 19 prix de matériaux, 17 de runes et
4 de bombes **dans la base**. Revenir à un code plus ancien ne les annule donc pas.

- **Attention** : les runes terre et argile (4 000 / 8 000) ne sont sûres qu'avec la règle « la bombe doit aussi détruire le
  matériau d'origine ». Si le code revient avant #134, remonter **tout de suite** ces deux prix à 45 000 et 63 000 dans le
  panel (🛒 Matériaux, runes & bombes → 🔮 Runes).
- **Un prix** : le changer dans le panel ; la décision n'est jamais rejouée.
- **Tout le barème** : les prix d'avant sont dans `admin_config_decisions.old_value` de cette décision. Livrer un appel
  `applyDecision({ id: '<nouvel id>', table: <old_value>, note: … })` : même transaction, mêmes contrôles (testé par
  `test/accessible-prices-134.test.js`). Stocks et achats passés ne bougent pas.

## Galerie privée du propriétaire (ticket #178)

`https://dig.lodygames.com/galerie` (ou `dig.lodylands.com/galerie`) : bestiaire complet et visuels des bâtiments, en
**lecture seule**, sans clé admin. Code : `server/ownerGallery.js` + `server/ownerGalleryPage.html` (hors de `public/`).

- **Accès** : session joueur normale du compte propriétaire (`creatures.TEST_ACCOUNT` : ID **et** pseudo vérifiés en base à
  chaque requête, plus la version d'authentification). Anonyme : 401 ; autre compte, VIP compris : 404. La page, le JSON, les images
  et l'export ont le même contrôle. Aucune route admin n'est ouverte et rien n'est écrit.
- **Contenu** : relu à chaque affichage dans les catalogues réels (espèces, éditions, village, niveaux, monuments, cultures).
  Rien à maintenir : une espèce ou un visuel ajouté apparaît seul, un visuel absent est affiché « manquant ».
- **Export** : bouton ⬇ → un fichier HTML autonome daté. C'est une copie figée, à retélécharger pour suivre les nouveautés.
- **Interdit** : déposer un export ou une capture de la galerie dans `public/` ou dans le dépôt (il est public).

## Vue du propriétaire : déjà livré, maintenant, à essayer (ticket #197)

`digorch status` affiche surtout les titres, qui décrivent souvent la première demande. La vue suivante, en **lecture
seule** et sans appel GitHub, répond à « quoi de neuf, que dois-je essayer ? » :

```
node /home/ubuntu/dig-worktrees/develop/scripts/owner-status.js
```

- **En cours** : déjà livré → maintenant → phase. Une validation lancée par `validate.js` est mesurée (fichiers faits, temps
  restant) et prime sur la phase déclarée. Sans processus vivant : « aucune session active ».
- **À essayer en priorité** : les 5 livraisons en ligne les plus récentes. « En ligne » est vérifié : le SHA du ticket doit être
  contenu dans la version servie ; sinon le ticket est classé « intégré, pas en ligne » ou « version non vérifiable ».
- **Remis « à faire » mais ignoré par la file** (#268) : le superviseur relance un ticket livré ou bloqué seulement sur un
  **commentaire** du propriétaire, pas sur un label ni une description modifiée. Cette ligne signale l'écart et la relance.
- Puis : en ligne sans essai précisé, bloqué, prévu (« nouveau » ou « reprise ; déjà livré … »).

**Source** : `state.db` du superviseur, complété par la fiche facultative `~/.local/state/dig-orch/briefs/<n>.json`, écrite par la
session avec `--brief` (options en tête du script). Sans fiche, la vue utilise `summary`, `next_action` et le SHA. Une fiche plus
ancienne que la session en cours ne sert pas à décrire le travail actuel.

**Titres** : la synchronisation du superviseur (toutes les 10 min) recopie seulement le titre. Priorité, état, date d'attente et
e-mails ne changent pas (contrôlé dans `ticket-101/2026-12-24/test_combined.py`).

**Raccord à `digorch status`** (section « POUR VOUS ») : patch `ticket-101/2026-12-24/lqorch.py.197.patch`, inclus dans
l'installateur unique de #101 et actif seulement après son lancement par l'opérateur. D'ici là, utiliser la commande ci-dessus.

## Notifications du téléphone (ticket #209)

Web Push standard (VAPID + chiffrement `aes128gcm`), sans dépendance ni service payant : le serveur parle directement au service de
notification du navigateur (Google, Mozilla, Microsoft, Apple). Code : `server/push.js` (moteur), `pushTransport.js` (chiffrement,
envoi), `pushText.js` (textes), `pushRoutes.js` ; client `public/js/push.js` et `public/sw.js`.

- **Opt-in strict** : un compte ne reçoit rien tant qu'il n'a pas activé un appareil (geste + autorisation du navigateur) **et** coché une
  catégorie. Déconnexion, changement de compte ou de mot de passe, suppression du compte : l'appareil ne reçoit plus rien.
- **Arrêt d'urgence** : admin → 📰 Actualités → 📱 Notifications du téléphone → décocher « activées » (ou une seule catégorie) → Enregistrer.
  Effet immédiat, sans redémarrage. À la reprise, rien de ce qui s'est passé pendant l'arrêt n'est envoyé.
- **Réglages** (`admin_config`) : `push_enabled` (true), `push_off_cats` (vide), `push_weekly_day` (7 = dimanche), `push_weekly_hour` (18, heure de
  Bruxelles), `push_gap_minutes` (5 : délai minimal entre deux envois, les événements sont réunis), `push_daily_max` (12 par 24 h).
- **Clé du serveur** : `server/data/dig.sqlite.push-vapid.json`, créé au premier démarrage (mode 600, jamais versionné, servi ni journalisé).
  Ne pas le supprimer : les appareils déjà activés devraient l'être à nouveau. `DIG_VAPID_PRIVATE_KEY` (facultatif) prime sur le fichier.
  La sauvegarde de la base ne le contient pas : après une restauration sur une autre machine, copier aussi ce fichier.
- **Autres variables, facultatives** : `DIG_PUSH=0` (arrêt complet), `PUSH_CONTACT` (contact VAPID ; défaut : adresse publique du jeu),
  `PUSH_TRANSPORT=file` + `PUSH_OUTBOX_DIR` (tests seulement, refusé en production).
- **Aucun envoi réel hors production** : base autre que `dig.sqlite`, `NODE_ENV` différent de `production` ou exécuteur de tests → envoi coupé.
- **Fonctionnement** : un passage par minute, comptes abonnés seulement. `push_watch` = dernier état observé ; une transition crée un
  événement unique, revérifié juste avant l'envoi. 4 essais au plus par appareil ; 404/410 → appareil retiré. Un envoi interrompu par
  un redémarrage n'est pas refait. Données effacées après 30 jours ; appareil non revu depuis 90 jours retiré.
- **Journal** : `journalctl -u dig | grep '\[push\]'` (jamais d'adresse, de clé ni de pseudo) ; volumes sur 14 jours dans la carte admin.
- **Retour arrière** : couper l'interrupteur, puis redéployer la version précédente ; les tables `push_*` (ajout seul) sont ignorées.

## Monuments à participations et bonus de récolte (ticket #210)

Code : `server/monumentParts.js` (parts, simulateur, ouverture, droits, pose), `server/harvest.js` (bonus au centième), page joueur
`public/js/monuments.js` ouverte par la bulle du village. Les monuments à dons libres (#132) gardent leur moteur.

- **Ouvrir le premier chantier** : admin → 🎅 Monuments → « Statue du premier mineur » (brouillon invisible, semé une fois) → « 🚧 Valider et ouvrir le
  chantier » → `GO`. Avant l'ouverture, tout se modifie ; après, parts, budget, recettes, début et visibilité sont figés (la fin peut être repoussée).
  Penser à passer l'annonce Bientôt `monuments-participations` en « ✅ Livré ».
- **Calculs** : K = max(1, A, ⌈A × D × r × L⌉) parts ; B = max(100, K) centièmes ; bonus d'un joueur = ⌊B × k / K⌋ centièmes par bloc.
- **Barème par défaut, réglable avant l'ouverture** : 5 pierres, puis + 5 charbon, + 5 argile, + 5 grès ; 1 participation par jour ; 5 jours visés, 60 %.
- **Bonus** : blocs ordinaires cassés à la main (sens du classement), bornés par les compteurs validés du serveur ; aucun rattrapage. Reliquat 0–99 dans
  `inventory_fractions` ; chaque unité entière a sa ligne `mined_bonus` dans `inventory_ledger`.
- **Arrêt d'urgence** : même rubrique → « ⏸ Suspendre les bonus de récolte » (droits et centièmes conservés).
- **Retour arrière du code** : suspendre les bonus, puis redéployer ; les tables `monument_parts`, `monument_rewards`, `inventory_fractions`, `harvest_*` sont
  ignorées et un chantier V2 refuse tout don (recette vide). Un monument posé s'affiche alors comme un bâtiment inconnu, sans perte.

## Retirer un chantier à dons libres (ticket #261)

- **Archiver** (panel → Monuments → Modifier → état `archived`) retire un chantier inachevé des écrans joueur, du « ! » et des dons : ancien lien ou page
  restée ouverte → 410 `retired`, « Ce chantier a été retiré. ». Rien n'est supprimé (définition, stades, dons, journal). Achevé, il reste en galerie.
- **Restitution** : jamais automatique depuis le panel. Une décision `retire: [slugs]` de `OWNER_DECISIONS` (`server/monuments.js`) archive puis rend chaque don
  réel dont le débit est prouvé (même compte, clé, matériau et quantité dans `inventory_ledger`), une fois : crédit `monument_refund` et ligne
  `monument_refunds` (ajout seul). Un cas douteux n'est pas rendu et figure dans `unclear` (audit `refund`).
- **Réutiliser** : remettre l'état `active` et de nouvelles dates ; un don rendu ne compte plus dans la progression.
- **Noël 2026** : décision `issue261-retire-noel-2026-2026-12-31`, une seule fois. La Statue du premier mineur (#210) n'est pas concernée.

## Rendement de la Forge (ticket #204)

Forge → Pierre, Grès ou Granite → **Rendement** : 1,1 à 1,5 matériau par bloc cassé à la main (niveaux 1 à 5), réel et ouvert à tous.

- **Code** : `server/harvestYield.js` (niveaux, coûts, travaux) ; le crédit passe par `server/harvest.js` (#210), au centième, avec le même reliquat que les
  monuments. Table `village_yields` (niveau et travaux par matériau), `village_yield_settings` (barème modifié). Aucun lien avec la Puissance.
- **Ce qui compte** : blocs à la main (règle `any_hit`) et Rage naturelle. Auto-Dig seul, bombes, runes, duels, potions de Rage, expéditions : quantité de base.
- **Régler** : panel → Village, carte « Rendement » (coûts et durées ; un travail déjà lancé garde son échéance). Le gain par niveau est fixe.
- **Couper** : drapeau `harvest_yield` sur OFF : plus d'achat ni de bonus, niveaux et stocks conservés. Les blocs cassés pendant l'arrêt ne sont pas rattrapés.
- **Retour arrière du code** : couper d'abord le drapeau, puis redéployer ; les deux tables sont ignorées par l'ancien code, rien n'est perdu.
- **Parcours** : `test/e2e/harvest-yield-204.e2e.js` (vrai minage compris).

## Épreuves et Résonance des filons (ticket #159)

Page « Épreuves » (bouton sous le bloc de l'écran Dig) : registre serveur `server/challenges.js` (`MODES`, `available(uid)`) et registre client
`public/js/challenges.js` (`DigChallenges.add` / `play(id)`). Un nouveau mini-jeu s'inscrit aux deux endroits sous le même identifiant ; toute autre
entrée (salles enfouies) utilise `available` et `play`, sans second moteur ni seconde récompense.

- **Résonance des filons** (`filons`) : règles, solveur et générateur `server/filonLogic.js` ; grilles et barème `server/filonData.js` ; progression
  `server/filons.js`. Chaque grille a une solution unique, prouvée, et se résout sans deviner. Le filon du jour est tiré à la première lecture, puis figé dans
  `filon_daily` ; si le générateur échouait, une grille de secours validée prend sa place (colonne `source`).
- **Réglages** : panel → 🧩 Épreuves (récompenses, filon du jour, suivi, solutions). Un barème modifié vaut pour les réussites suivantes.
- **Récompenses** : une fois par niveau et par jour (`filon_solves`, clé primaire compte + grille), écrites dans `inventory_ledger` (`kind = 'filons'`).
- **Couper** : 🧪 Avant-premières → `filons` → OFF. Réussites et grilles commencées sont conservées. **Retour arrière du code** : les tables `filon_*` sont ignorées.
- **Changer une grille permanente** : nouvelle grille et `version` + 1 dans `filonData.js` ; les tests refusent une grille ambiguë ou à deviner.
- **Socle des jeux de réflexion** : `server/logicGame.js` (tables, brouillons, jeu du jour, récompense unique, barème, panel) et `public/js/logicGame.js` (liste,
  enregistrement, indice, victoire). Un nouveau jeu fournit ses règles, ses grilles, ses textes et son plateau.

### Les Galeries oubliées (ticket #251)

- **Où** : Dig → Épreuves ; salle enfouie « Galerie des balises » (`beacons` dans `server/rooms.js`), même progression. Drapeau `galleries` (bêta réelle),
  essai isolé `galleries_trial` (Paramètres → Bêta).
- **Règles** : `public/js/galleryRules.js`, un seul fichier pour l'écran et le serveur. Solveur, indice et générateur : `server/galleryLogic.js` ; grilles et barème :
  `server/galleryData.js` ; tables `gallery_*` (`kind = 'galleries'` dans `inventory_ledger`). Chaque grille a un seul chemin gagnant, prouvé.
- **Difficulté** : `SPECS` borne `look` (pas à imaginer pour écarter une mauvaise direction) et `choices` (carrefours). Changer une grille : `version` + 1.
- **Réglages et solutions** : panel → 🧩 Épreuves → Les Galeries oubliées.
- **Retour arrière** : `galleries` et `galleries_trial` sur OFF, puis le code. Les tables `gallery_*` et les portes `beacons` sont ignorées, rien n'est perdu.

## Épreuve des profondeurs, mode Survie (ticket #245)

- **Où** : Collection → Diglings → Survie, et page Épreuves. Drapeau `survival` (bêta réelle), essai isolé `survival_trial`.
- **Code** : règles pures `server/survivalCore.js` (combats de `server/wildCaveCombat.js`, sans copie), barème `server/survivalData.js`, épreuves et
  versements `server/survival.js`, essai `server/survivalTrial.js`, écran `public/js/survival.js`. Simulation : `node tools/balance/survival-245-sim.js`.
- **Barème** : panel → 🧩 Épreuves → « Épreuve des profondeurs ». Versionné et journalisé (`creature_audit`), figé au départ de chaque épreuve.
- **Règles d'intégrité** : ⚡ débitée une fois au départ ; une épreuve en cours par compte ; versement à la fin, dans une seule transaction ; paliers uniques
  par compte et jour de Bruxelles (`survival_tiers`), premières victoires uniques à vie (`survival_firsts`). Sceaux fermés : le lot reste dû.
- **Retour arrière** : mettre d'abord `survival` sur OFF (les Diglings engagés sont libérés aussitôt ; épreuve, record et paliers conservés), puis le code.
  L'ancien code ignore les tables `survival_*` ; à la réouverture, l'épreuve suspendue reprend au même tour.
- **Suites** : #249 lira `survival.summary(userId).eligible` pour son entrée ; #254 et #255 changent le moteur ou le bonus de niveau (`levelPct`) sans toucher
  aux records ni aux épreuves en cours, dont les forces sont figées dans `survival_runs.params`.

## Parties du jour des Épreuves (#260)

- **Règle** : dans chaque épreuve, une partie gratuite par compte et par jour (minuit à Bruxelles), puis 1, 2, 4, 8, 16, 32 et 64 gemmes ; 8 parties par jour au plus.
  Compteur commun aux niveaux, au défi du jour et à la salle enfouie. Survie : en plus de l'énergie. Duels, grottes, minage et village : non concernés.
- **Code** : `server/challengePlays.js` (moteur unique), appelé par `start` de `logicGame.js`, `tower.js` et `survival.js` dans la transaction qui crée la partie ;
  écran `public/js/plays.js`. Nouvelle épreuve : une ligne dans `DISCIPLINES`, un `begin` dans son départ, `plays` dans sa vue.
- **Ce qui compte** : un départ réussi. Refus, erreur, écran ouvert et reprise ne comptent pas ; abandonner ne rend rien. Grilles : la partie reste ouverte jusqu'à la
  réussite, même le lendemain. Un départ payant exige le devis affiché ; la même clé de requête ne débite qu'une fois.
- **Réglages** : panel → 🧩 Épreuves → Parties du jour (règle active, gratuites, prix de base, multiplicateur, maximum), journal des 40 dernières parties, remise à zéro du
  compteur d'un joueur pour une recette (sans rendre de gemme).
- **Données** : `challenge_plays` (une ligne par partie : rang, prix, gemmes avant / après) et `challenge_play_settings`, en ajout seul ; `gem_ledger` débité aussi s'il est actif.
- **Couper sans livrer** : décocher « Règle active » ; les parties redeviennent libres. **Retour arrière du code** : sans préalable, les deux tables sont ignorées ;
  gemmes dépensées et progression restent telles quelles. Une grille lancée mais jamais touchée redevient simplement une grille neuve.

## Tour des mineurs, défis de frappes en solo (ticket #246)

- **Où** : Dig → Épreuves → Tour des mineurs, et bouton « Défi solo » de la fenêtre des duels. Drapeau `tower` (bêta réelle), essai isolé `tower_trial`.
- **Code** : règles pures `server/towerCore.js`, étages et versements `server/tower.js`, essai `server/towerTrial.js`, écran `public/js/tower.js`. Le recomptage
  des frappes est `pvpDuels.scoreTaps`, avec les seuils anti-triche des duels : les changer dans ⚔ Duels PvP vaut aussi pour les départs suivants de la Tour.
- **Arrêt à l'objectif** (retour du propriétaire du 29/12/2026) : la frappe valide qui atteint l'objectif ferme la partie, dans le navigateur comme au serveur ; tout
  surplus est ignoré. Record = meilleur temps (`best_ms`) ; `best_score` garde les anciens records en frappes, plus affichés.
- **Barème** : panel → 🧩 Épreuves → « Tour des mineurs ». Versionné, figé au départ de chaque essai. Un objectif ou une durée modifiés ouvrent un nouveau record.
- **Règles d'intégrité** : un essai en cours par compte ; journal recompté par le serveur, envoi unique, possible 2 h après la fin ; réussite et versement dans
  une seule transaction, une fois par étage et par jour de Bruxelles (`tower_clears`), `kind = 'tower'` et `ref = tower:<compte>:e<étage>` dans `inventory_ledger`.
- **Calibrer** : le panel donne, par étage, joueurs, essais, réussites et frappes par seconde, puis la répartition doigt, souris, clavier.
- **Retour arrière** : mettre d'abord `tower` et `tower_trial` sur OFF, puis le code. Les tables `tower_*` sont ignorées par l'ancien code ; réussites et records gardés.

## Mes Diglings : galerie de cartes et fiche (ticket #252)

- **Une seule vue** : `public/js/diglingCards.js` (cartes, filtres, tri, lots de 24), montée par `creatures.js` dans Collection → Diglings et dans le
  village (maison, bulle). La fiche (`_sheet`) réutilise les blocs et transactions existants ; rubrique ajoutée = une ligne dans `panes`.
- **Expédition ≠ aventure** : `mineState` lit `exploration.current.kind` envoyé par le serveur, jamais la durée. Groupes et pictogrammes : `GROUPS`.
- **`server/viewCache.js`** : catalogues et réglages lus une fois par vue (3,5 s → 0,25 s à 200 Diglings). Lecture seule et synchrone uniquement ; rien n'est
  gardé entre deux requêtes. `?compact=1` : blocs communs envoyés une fois, dépliés par `_unpack` ; sans ce paramètre, la réponse est inchangée.
- **« Tout récupérer »** : `POST /api/creatures/explore/claim-all`, 60 expéditions au plus par appel, chacune passe par `claim` ; aventures exclues.
- Tri et favoris : gardés sur l'appareil (`dig_digling_sort`, `dig_digling_favs`), pas sur le compte.
- Aucune migration ni drapeau. Retour arrière : redéployer la version précédente. Parcours réel : `test/e2e/mes-diglings-252.e2e.js`.

## Scierie et carriole de récolte (ticket #281)

Module `server/sawmill.js`, écran `public/js/cart.js` + `_screens.sawmill` (village.js), panel 🏡 Mon village → Niveaux & forge → « 🪚 Scierie et carriole ».

- **Bâtiment** `scierie` (2×1, sans niveau) : 2 000 pièces, 4 bois, 15 pierre, donc ni planche ni lingot. Offerte une fois à un compte dont l'Atelier d'artisanat existait à l'ouverture.
- **Planches** : recette, stock et provenance inchangés (2 bois, 10 min, 5 par lot), réglage unique dans `chest_key_settings`. Un lot lancé à l'ancien atelier s'y récupère toujours.
- **Carriole** : 4 planches, 6 bois, 2 lingots de fer, 1 000 pièces, 15 min. Permanente, une par Digling, à part des deux sacoches ; un départ long prend seul une carriole rangée.
- **Récolte longue** (lieux ordinaires seulement) : 2 h avant vitesse et charge, ⚡36, quatre récoltes ordinaires tirées à la suite, chacune avec ses bonus de sacoche et de niveau, XP ×2. Graine, trouvailles rares, garantie de graine, risque de maladie et mission : comptés une fois. Règles figées dans `params.cart`.
- **Équilibrage** : `node tools/balance/cart-281-sim.js` (moins d'une minute) compare une longue à quatre courtes avec le vrai moteur.
- **Retour arrière** : drapeau `sawmill` sur OFF **avant** tout retour de code. Planches de nouveau à l'Atelier, départs longs refusés ; carrioles, lots et sorties en cours conservés. Ajouter une carriole : une entrée dans `CARTS` et `DEFAULTS.carts`, plus son image.

## Deux sacoches par Digling (ticket #256)

- **Emplacements** : `leather_gear.slot` = `sacoche` (1) ou `sacoche_2` (2). La base refuse elle-même un troisième objet, un même objet porté deux fois et deux
  modèles identiques sur un Digling (index `idx_leather_gear_model`). La sacoche d'avant #256 reste à l'emplacement 1.
- **Modèles** : `ITEMS` et `DEFAULTS` de `server/leather.js` (12 modèles ; ressource visée, quantité, chance, charge, niveau d'atelier 1 / 2 / 3). Un modèle de plus :
  une ligne dans chacun, ses noms en cinq langues, son image (`tools/creatures/generate-satchel.js`).
- **Butin** : tiré comme avant, puis `leather.resolve` ajoute le bonus à UNE ressource visée réellement obtenue. Jamais deux sacoches sur la même ressource, jamais
  un tirage de plus ; Poche à graines : 25 % de chance d'une graine identique si une graine a été trouvée.
- **Charge** : figée au départ avec les sacoches (`params.load`), transmise à `diglingStats.tripMs`. Réservé aux expéditions ordinaires de récolte.
- **Panel** : 🏡 Mon village → Niveaux & forge → Maroquinerie : quantité, chance, charge, niveau, recette, activation par modèle, plafond total ; « Aperçu » montre
  les durées avant d'enregistrer. Un réglage vaut pour les fabrications et départs suivants ; les objets possédés restent.
- **Mesures** : `node tools/balance/bags-256-sim.js`. Parcours réel : `test/e2e/bags-256.e2e.js`.
- **Retour arrière** : d'abord mettre quantité 0 et charge 0 (ou désactiver le modèle), sans toucher aux possessions. L'ancien code ne connaît pas l'emplacement 2 : si la
  version précédente doit être redéployée, les objets restent en base et ne sont pas perdus.

## Statistiques des Diglings par espèce et niveau (ticket #254)

Une seule formule, `server/diglingStats.js`, lue par la fiche, les grottes, l'Épreuve des profondeurs et les expéditions.

- **Niveau 1 = statistiques de naissance** (`creatures.birth_stats`, jamais réécrites). Chaque niveau ajoute un % de la valeur de naissance selon le profil de
  l'espèce : équilibré 4 / 3 / 2 (PV / attaque / défense), robuste 5 / 2,5 / 2,5, offensif 3,5 / 4 / 1,5, agile 3,5 / 3,5 / 1,5. Le bouclier ne monte pas.
  Le profil se déduit des statistiques de l'espèce ; le panel peut l'imposer.
- **Initiative** : naissance + 1 par niveau. Le plus rapide agit en premier, une action chacun par tour ; égalité : le joueur aux tours impairs, l'adversaire aux
  tours pairs. Un combat commencé avant la mise en service garde l'ancien ordre (`Combat.LEGACY`).
- **Vitesse d'expédition** : 0,5 à 5 % selon le type, + 1,5 point par niveau, 20 % au plus. Durée = base × (1 + charge) / (1 + vitesse), à la seconde, jamais sous
  5/6 de la base (25 min pour 30). Récoltes ordinaires seulement. `charge` = poids des sacoches portées (#256), 12 % au plus.
- **Épreuve des profondeurs** : l'ancien +3 % par niveau (`levelPct`) ne sert plus que si la progression est coupée ; jamais les deux à la fois.
- **Panel** : 🏡 Mon village → Niveaux & forge → 📈 Statistiques des Diglings (bornes serveur, tableau aux niveaux 1 / 5 / 10, journal). Un réglage vaut pour les
  combats et départs suivants. Table `digling_stats_settings`, en ajout seul.
- **Mesures** : `node tools/balance/digling-stats-254-sim.js`. L'option `--species` cite des espèces secrètes : jamais dans un rapport ni un commentaire.
- **Retour arrière** : décocher « Progression active » (effet immédiat, rien à restaurer). Revenir ensuite au code précédent est sans risque : la table reste, inutilisée.

## Exploration : expéditions par destination (ticket #253)

- **Une seule table par lieu** : `server/creatureForage.js` (`DEFAULT_PUBLIC.tables`, réglages du panel par-dessus). `place()` (lieu sans Digling), `preview()` (un
  Digling) et `roll()` (tirage) passent par `compatible()` : l'écran ne recalcule rien. Tout `pct` = vraie chance d'en rapporter au moins un.
- **Régime** : il compte pour ce qui se mange ou se chasse. `CARRIED` (roseau, saxifrage) et les graines : tous les régimes. Nombre de trouvailles inchangé.
- **Graines** : chance de base PAR LIEU (`forage.public.seedZones`, panel → Diglings → Régimes et butins → « Chaque lieu » ; vide = taux commun), puis niveau (+0,25 point).
  Décision unique `issue253-seed-by-place-2026-12-30` : 12,5 % partout sauf les trois lieux à graine rare (6,25 %). Taux déjà réglé dans le panel → respecté.
- **Durée d'une sortie** : `tripMs()` dans `creatureExplore.js`, seule formule (départ, sélecteur, aperçu). #254 et #256 la complètent là, jamais ailleurs.
- **Plusieurs départs** : `POST /api/adventures/send`, 60 Diglings au plus, chacun par `depart` (transaction et clé propres) ; réponse `{ sent, refused }`.
- **Client** : `public/js/adventures.js` (`DigAdventures.open(done, uuid, { tab, item })`). Un écran ouvert = un niveau de Retour (`data-back-depth`).
- **Retour arrière** : redéployer la version précédente ; elle ignore `seedZones` et retrouve 6,25 %. Sorties en cours : lieu, fin et butin figés, inchangés.
  Fermer la vue seule : drapeau `adventures` OFF, les expéditions restent sur la fiche. Parcours réel : `test/e2e/destinations-253.e2e.js`.

## Sceaux de maîtrise (ticket #232)

Compétences de combat trouvées dans la mine et enseignées aux Diglings. Catalogue : `server/sealData.js` ; règles et stock : `server/seals.js` ; effets de
combat : `server/wildCaveCombat.js` (`me.ability`, contrat commun à tout futur mode PvE) ; illustrations : `tools/creatures/generate-seal.js`.

- **Réglages** : panel → 🥚 Diglings → 🕳️ Grottes → « Sceaux de maîtrise » (chances, profondeurs, plafond par jour, prix, niveau et effets, pause par sceau).
  Un effet est figé au départ du combat : aucun réglage ne touche un combat en cours.
- **Trouvailles** : un tirage par bloc ordinaire validé et fini à la main (`creatures.ordinaryProgress`, preuve commune avec les œufs cachés, curseur propre
  `seal_cursors`). Premier sceau : une fois par compte dès 40 m, rétroactif.
- **Emplacements (#255)** : attaque et protection spéciales dans `seal_slots`, talent dans `seal_active` (inchangé). Prêtes, elles remplacent le geste normal sous le même bouton ; en recharge, le geste
  normal revient. Une compétence n'occupe qu'un emplacement. `seals.loadoutOf()` donne tout ce qu'un combat fige. Ajouter un sceau : `server/sealData.js`, son image, son geste (`combatArena.js`).
- **Tirage (#255)** : la rareté d'abord (fréquence totale inchangée), puis le sceau selon son poids, ×3 si un Digling du joueur peut encore l'apprendre (« Priorité aux sceaux utiles »).
- **Panel (#255)** : rareté, poids, affinités, niveau et effets, avec « Calculer l'aperçu sans enregistrer ». Chaque changement monte la version et reste dans `creature_audit`.
- **Registre** : `seal_ledger` (ajout seul) porte l'origine de chaque unité (`intro`, `mine`, `learn`, `sell`). Une nouvelle source appelle `seals.grant()`.
- **Couper** : drapeau `seals` sur OFF. Plus de trouvaille ni d'apprentissage, talent natal en combat ; stock et compétences apprises sont conservés.
- **Retour arrière du code** : couper d'abord le drapeau, puis redéployer. Les tables `seal_*` sont ignorées ; un combat en cours continue avec le talent natal.
- **Simulations** : `node tools/balance/skills-255-sim.js` (emplacements, Épreuve, trouvailles), `node tools/balance/seals-232-sim.js` (combats) et `--drops` (trouvailles et pièces par semaine).

## Lots de matériaux des coffres de la mine (ticket #274)

- **Quoi** : chaque coffre trouvé en minant donne, **en plus** de sa récompense habituelle, un lot de matériaux communs. Tirage séparé (`public/js/chestLots.js`,
  sel `reward:chest_lot`) : pièces, fragments, boosts, bombes et runes gardent leurs chances. Coffres de la Boutique inchangés.
- **Quantités en ligne** : Vieille caisse 65 % 3–6 pierres ou 35 % 2–4 charbons ; Coffre en bois 60 % 5–10 pierres ou 40 % 3–6 charbons ; Coffre en fer 40 % 8–14
  pierres, 30 % 5–8 charbons ou 30 % 6–10 pierres + 3–5 charbons. Rien ne les multiplie (ni Rendement de la Forge, ni Sac, ni Trésors, ni boost).
- **Régler** : panel → Coffres & drops → fiche d'un coffre de la mine → « Lot de matériaux, en plus », puis Publier. Versions, comparaison, simulation et retour
  arrière comme les autres chances. **Couper** : retirer toutes les lignes des trois coffres et publier. La décision `issue274-…` n'est jamais rejouée.
- **Crédit** : `server/mineLots.js`, par `POST /api/me/chest/claim`. Une ligne par bloc dans `mine_chest_lots` (index unique, ajout seul), livre `inventory_ledger`
  type `mined_chest`. Jamais plus de lots que de coffres validés par le serveur ; un coffre pas encore validé reste en attente dans la sauvegarde.
- **Auto-Dig** : connecté, même lot qu'à la main. Hors ligne, il n'ouvre aucun coffre, donc aucun lot. Sans compte : pas d'inventaire, pas de lot.
- **Équilibre** : `node tools/balance/chest-materials-274-sim.js` (par 100 blocs et par heure, courbe actuelle et courbe proposée de #266).
- **Retour arrière du code** : sans risque, l'ancien code ignore `materials` et la table. Les matériaux déjà reçus restent acquis.

## Essais rapides (ticket #219)

Règle : `CLAUDE.md`, « Recette dans le vrai jeu d'abord ». Depuis le 30/12/2026, ces essais sont **facultatifs** : un lot autorisé part directement en réel, le
propriétaire y joue quand il veut, et un rapport donne d'abord le chemin réel. Un nouvel essai se crée seulement pour une attente longue ou un scénario
dangereux pour les données ; son absence ne bloque aucune livraison.

**Accès** (#269) : un seul chemin, **Paramètres → Bêta → « Essais rapides »** (aussi depuis l'explication du bandeau de bêta), puis le nom de l'essai. Ouvert à
tous les inscrits, même sans village ; aucun écran de jeu ne propose d'essai et il n'existe pas d'option pour en réafficher. La liste vient des drapeaux
(`server/trialHub.js`, `GET /api/quick-trials`), l'écran de `public/js/trialHub.js`. Parcours réel de tout le catalogue : `test/e2e/trial-hub-269.e2e.js`.

**Parcours disponibles**

| Activité | Durée réelle | Essai | Nom dans la liste | Drapeau |
|---|---|---|---|---|
| Forge, +1 dégât Pierre (#180) | 4 h 30 | ≈ 25 s | Forge : +1 dégât | `forge_power` |
| Forge, Rendement (#204) | 1 h au niveau 1 | ≈ 1 min | Forge : rendement | `forge_yield` |
| Fonderie (#203) | 15 min par lingot | 15 s par lingot | Fonderie | `foundry` |
| Sacoche (#213) | 50 min | ≈ 10 s | Sacoche | `satchel_trial` |
| Carriole : fabriquer, comparer récolte normale et longue (#281) | 15 min de fabrication, 30 min puis 2 h de sortie | ≈ 25 s | Carriole et récolte longue | `cart_trial` |
| Deux sacoches : fabriquer, en porter deux, comparer durée et butin (#256) | 20 min de fabrication, puis 30 min de sortie | ≈ 30 s | Deux sacoches | `bags_trial` |
| Camp d'entraînement (#214) | 1 h 40 | ≈ 15 s | Camp d'entraînement | `camp_trial` |
| Puits et cultures, champ gardé après la récolte (#171, #172, #235) | 4 h 30 | ≈ 25 s | Puits et cultures | `crops_trial` |
| Puits évolutif, niveaux 1 à 5, récolte de 1 à 5 seaux (#236) | 7 h 30 de travaux, 30 min par collecte | ≈ 1 min | Puits amélioré | `well_trial` |
| Climats et Pharmacie : remède préparé d'avance, retour malade imposé, soin ou guérison seule, jour suivant (#279) | 30 min de récolte, 2 h de maladie | ≈ 40 s | Climats et Pharmacie | `climate_trial` |
| Composteur et engrais : composter, puis deux champs côte à côte, un à trois engrais sur l'un (#239) | 20 min de compost, 4 h de pousse | ≈ 45 s | Composteur | `compost_trial` |
| Verger : préparer, planter, arroser, puis récolter deux fois la même plante (#241) | 30 min, 6 h de pousse, 4 h entre deux récoltes | ≈ 75 s | Verger | `orchard_trial` |
| Ferme (#227) | 4 h 30 | ≈ 25 s | Ferme | `farm_trial` |
| Extensions de parcelles simultanées (#233) | 28 h et deux niveaux de maison | ≈ 90 s | Plusieurs extensions | `parcels_trial` |
| Statistiques par niveau (#254) | 30 min par sortie, plusieurs jours pour monter de niveau | 15 à 18 s la course, ≈ 1 min avec les trois combats | Statistiques | `stats_trial` |
| Compétences par affinité : trois emplacements, puis un combat (#255) | trouvailles au hasard | ≈ 30 s par combat | Compétences | `skills_trial` |
| Expéditions par destination (#253) | 30 min par sortie | 3 s par sortie, ≈ 1 min en comparant | Destinations | `places_trial` |
| Graine garantie au dixième retour, un Digling par régime (#227) | dix sorties de 30 min | ≈ 10 s | Graine garantie | `seeds_trial` |
| Potions de Rage I, II, III (#228) | 1 h 10 | ≈ 15 s | Potions de Rage | `potion_trial` |
| Potion de Force : préparer, boire, frapper pendant l'effet puis après (#242) | 10 min | ≈ 45 s (effet réel de 30 s) | Potion de Force | `force_trial` |
| Potion de Dextérité : préparer, boire, comparer la réserve pendant l'effet puis après (#275) | 10 min | ≈ 45 s (effet réel de 30 s) | Potion de Dextérité | `dexterity_trial` |
| Digling événementiel et son monde exclusif (#229) | 1 h 30 | ≈ 15 s | Monde de Noël | `world_trial` |
| Œuf de Glace et chasse du carnivore (#224) | 3 h 30 | ≈ 20 s | Carnivore | `hunt_trial` |
| Œuf caché, éclosion et chasse (#225) | 12 h 30 | ≈ 1 min | Œuf caché | `hidden_trial` |
| Sceau trouvé, appris, puis deux combats comparés (#232) | trouvaille au hasard | ≈ 1 min | Sceaux | `seals_trial` |
| Épreuve des profondeurs : vagues, choix, défaite, record (#245) | sans attente, plusieurs minutes | ≈ 1 à 2 min | Survie | `survival_trial` |
| Tour des mineurs : réussite, échec, nouvelle tentative, étage suivant (#246) | 30 s à 2 min par étage | ≈ 40 s | Tour des mineurs | `tower_trial` |
| Coups de main entre amis : aider, puis être aidé (#247) | 6 h | 2 min au plus, ≈ 20 s de gestes | Coups de main | `friends_trial` |
| Semaine de confrérie, seul, à 2 ou à 4 (#248) | 7 jours | ≈ 10 s à 1 min | Semaine de confrérie | `brotherhoods_trial` |
| Parties du jour : gratuite, 1, 2, 4 gemmes, solde trop court, minuit (#260) | une journée | ≈ 30 s | Parties du jour | `plays_trial` |
| Les Galeries oubliées : deux grilles, indice, réussite, récompense simulée (#251) | sans attente | ≈ 1 min | Galeries oubliées | `galleries_trial` |
| Salle enfouie : trois blocs, une porte, six coups, une épreuve (#249) | 10 à 20 blocs, puis au hasard | ≈ 15 s, puis ≈ 40 s de Tour | Salles enfouies | `buried_rooms_trial`, puis `tower_trial` |
| Coffres de la mine : trois coffres, à la main ou à la clé, avec leur lot de matériaux (#274) | au hasard du minage | ≈ 1 min | Coffres de la mine | `chests_trial` |
| Minage profond, actuel et proposé (#266) | plusieurs jours pour atteindre 900 m | 2 × 40 s | Minage profond | `mining_trial` |
| Digling animé (#185) | — | démonstration en boucle | Digling animé | réglage des créatures `anim` |
| Aventure, lieu découvert, alchimie (#188) | 2 h 30 | ≈ 15 s | Aventure | `adventure_trial` |

Sans essai, volontairement : Atelier (#182) et grottes (#184), cycles validés par le propriétaire le 28/12/2026.

**Aventures (#188)** : l'ancien essai isolé de 2 h est retiré ; ses lignes (`adventure_runs`, `adventure_diglings`, `adventure_places` de portée
`sandbox`) restent en base sans être lues ni converties. Une aventure réelle est une ligne `kind = 'adventure'` de `creature_explorations`. Avant tout
retour arrière du code, mettre le drapeau `adventures` sur OFF ; une aventure récupérée pendant le retour arrière est reconnue au redéploiement.

**Amis et coups de main (#247)** : règles dans `server/friendCore.js` (gain, limites), relations et journal dans `server/friends.js`. Réglages : panel →
🤝 Amis et coups de main (`friend_settings`) ; ouverture : drapeau `friends`. Une aide avance l'échéance enregistrée du chantier (`village.shorten`) : couper
la fonction ou revenir au code précédent ne reprend rien. Seule exception au retour arrière du code : la construction du Camp d'entraînement, dont le temps
gagné est dans `village_buildings.build_cut_ms`, colonne ignorée par l'ancien code (le camp encore en construction reprend sa durée normale).

**Confréries (#248)** : règles pures dans `server/brotherhoodCore.js`, groupes, points et lots dans `server/brotherhoods.js` (tables `brotherhood*`, journal en
ajout seul). Réglages bornés et simulation : panel → 🏮 Confréries ; un chantier lancé garde le barème figé à son lancement. Semaine du lundi 00:00 au dimanche
24:00 (Bruxelles), sans tâche planifiée : tout est réglé à la lecture. Les lots dus se calculent depuis les points enregistrés et une ligne unique par compte,
semaine et palier empêche tout double lot. Ouverture : drapeau `brotherhoods` (OFF = écran masqué, plus aucun point, données conservées). Avant tout retour
arrière du code, mettre `brotherhoods` sur OFF. Aucun effet sur les classements ni sur les Compagnies (#82).

**Salles enfouies (#249)** : `server/rooms.js` (tables `buried_*`). Une salle = une ligne du registre `ROOMS` qui pointe vers un mode de `server/challenges.js` ;
nouveau mini-jeu : inscrire son mode, puis ajouter la salle (textes `n_<id>` et `g_<id>` dans `public/js/rooms.js`). Découverte : curseur propre sur les blocs
ordinaires finis à la main, une porte fermée par type au plus. Cadence, plafond, coups et types : panel → 🧩 Épreuves. Drapeau `buried_rooms` : OFF = plus de
porte ni de liste, tout est conservé, les Épreuves restent accessibles ; à couper avant un retour arrière du code (tables ignorées par l'ancien code).

**Ajouter un essai**

1. Sortir du vrai moteur la fonction pure qui produit l'effet (exemples : `leather.sourceOf`, `crops.watered`, `creatureExplore.trialTrip`) ;
   le vrai jeu ET l'essai l'appellent. Ne jamais recopier une formule ni un barème.
2. `Quick.create({ key, fresh, settle, actions })` : tout l'état tient dans `preview_sandbox_state`. Gestes communs : `kit`, `pay`, `begin`,
   `finish`, `add`, `stepView`. Exemples : `server/activityTrials.js`, `server/forgePower.js`.
3. Drapeau dans `server/previews.js` : `ownEntry`, `publicLocked` (un essai ne devient jamais réel), `testReady` = le test d'isolation.
4. Fenêtre `DigQuickTrial.create({ id, api, title, draw })`, une action à la fois. Accès :
   une ligne dans `ITEMS` et son nom en cinq langues (`public/js/trialHub.js`, #269) ; `test/trial-hub-269.test.js` échoue si
   un essai manque au catalogue ou si un écran de jeu en ouvre un.
5. Tests : empreinte de **toute** la base avant / après pour un compte standard, `lody` et un joueur sans prérequis ; vrai travail en cours
   intact ; e2e chronométré. Modèle : `test/activity-trials-219.test.js`.

**Couper** : panel → 🧪 Avant-premières → le drapeau → OFF. Le bouton disparaît ; la vraie activité n'est pas touchée.

## Habillage du jeu : galerie des mineurs (ticket #282)

- **Retour arrière immédiat, sans redéploiement** : panel → Config → 🎨 Affichage → « Habillage du jeu » = `classique`. Chaque joueur retrouve
  l'ancien thème à son prochain chargement. Retour : `galerie`. Clé `game_look` ; aucune donnée de joueur n'est lue ni écrite.
- **Une seule feuille** : `public/css/gallery.css`, toujours chargée en dernier ; `server/gameLook.js` la retire de la page en `classique`. Le
  décor (`public/assets/decor/v1/`, deux fichiers ; fondu du bord droit : `art/concepts/265/fondu-droit.js`) n'apparaît que si `html[data-screen="dig"]` (posé par `switchView`).
- **Nouvel écran** : utiliser les variables (`--bg`, `--surface`, `--text`, `--muted`…), jamais un fond bleuté écrit en dur. Nouveau dessin du
  décor : nouveau nom de fichier (cache d'un an).
- **Voile et lanternes (#285)** : panel → Config → 🎨 Affichage → « Assombrissement du décor (%) » (`game_look_veil`, 0 à 40, défaut 26) et
  « Lanternes animées » (`game_look_lanterns`, `off` = lueur fixe). Effet au prochain chargement. Le voile ne touche que le dessin. Les lueurs suivent
  la hauteur de `#app` comme l'image : un nouveau dessin impose de recalculer `.ln-l` / `.ln-r` (`test/decor-lanterns-285.test.js` compare au
  centre des flammes). Contrôle : `test/e2e/decor-lanterns-285.e2e.js`.
- **Village animé (#290)** : panel → Config → 🎨 Affichage → « Village animé » (`village_fx`, `off` = village immobile, sans effet), séparé des lanternes.
  La brume dérive dans un masque fixe (`public/js/villageMist.js`) ; un bâtiment au travail le montre (`public/js/villageLife.js`) d'après la seule vue
  serveur : jamais d'effet pour « prêt », « en pause » ou « inactif ». Nouvel atelier : une ligne dans `_job` (état) et une dans `FX` (points relevés sur
  l'image 768 px) ; nouvelle image d'un bâtiment = nouvelle ligne `FX`, sinon aucun effet. Contrôle : `test/e2e/village-life-290.e2e.js`.
- **Contrôle visuel** : `test/e2e/gallery-look-282.e2e.js` (avant / après, 5 largeurs, 5 langues, contraste, fluidité).

## Minage profond : courbe de saison (ticket #266)

- **Règle** : `server/miningRules.js`. Une saison qui commence le jour `mining_curve_from` (04/01/2027, UTC) ou après utilise la courbe adoucie
  (`public/js/miningCurve.js`, même calcul dans le jeu et l'anti-triche) et donne 2 matériaux de base par bloc dès 250 m. Sous 100 m, rien ne change.
- **Jamais en cours de saison** : Config → Saisons et ligues refuse une date qui changerait la saison active.
- **Retour arrière** : Config → `mining_curve_until` = date du lundi suivant (AAAA-MM-JJ). Les anciens PV reviennent à ce reset, sans redéploiement.
  Annuler avant la bascule : `mining_curve_from` = `jamais`, puis archiver l'annonce programmée `2027-01-04-minage-profond` (📰 Actualités).
- **Ne pas revenir au code d'avant #266 pendant une saison adoucie** : les PV changeraient en pleine saison.
- **Suivi** (lecture seule, agrégats) : `node tools/balance/deep-mining-266-watch.js --db /home/ubuntu/Dig/server/data/dig.sqlite`.
- Journal d'inventaire : `mined_deep` = deuxième unité d'un bloc cassé dès 250 m.

## Niveaux avancés payés surtout en pièces (ticket #276)

- **Règle** : `server/advancedCosts.js`. À partir du jour `village_costs_from` (04/01/2027, 00:00 UTC), 14 niveaux (3 à 5) de six bâtiments coûtent plus
  de pièces et moins de matériaux. Vérifié au démarrage puis chaque minute ; chaque passage est noté dans `village_audit` (`advanced_costs`).
- **Annuler ou revenir en arrière** : Config → Saisons et ligues → `village_costs_from` = `jamais`. Les anciens coûts reviennent aussitôt ; chantiers payés,
  niveaux et stocks ne bougent pas. Archiver aussi l'annonce `2027-01-04-niveaux-avances-pieces` si elle n'est pas encore parue.
- **Ajuster un seul prix** : 🏡 Mon village → table des niveaux. Une valeur saisie là n'est jamais écrasée, ni à l'aller ni au retour.
- **Revenir au code d'avant #276** ne rend pas les anciens prix : mettre d'abord `jamais`.
- **Simulateur** : `node tools/balance/coin-sinks-276-sim.js`. Plafond à respecter : un prix unique doit rester sous les pièces libres d'une semaine d'un
  joueur occasionnel, car les pièces repartent à zéro à chaque saison.

## Matériaux : coûts, rendement profond et prime de rareté (ticket #288)

`server/materialBalance.js`, cinq réglages dans Config → Saisons et ligues :

- **Coûts** (`material_costs_from`, 31/12/2026) : extensions, maison 3 à 10, Puits et Ferme (construction et niveau 2) demandent moins d'argile, de lingots, de
  granite et de pierre. Pièces, fragments et durées inchangés. Retour arrière immédiat : `jamais`. Une ligne réglée dans Mon village n'est jamais écrasée.
- **Rendement profond** (`material_yield_from`, saison du 11/01/2027) : granite et fer ×3 dès 500 m puis ×4 dès 750 m ; pierre, grès et charbon ×3 dès 750 m. Annuler
  avant : `jamais`, puis archiver l'annonce `2027-01-11-materiaux-en-profondeur`. Après : `material_yield_until` = date du lundi suivant, sans redéploiement.
- **Prime de rareté** (`material_demand_pct` = 80, `material_demand_stock` = 50) : vente mieux payée quand le stock commun d'un matériau est sous 50 unités. Toujours
  sous le prix d'achat et sous ce que rapporterait une rune ou une bombe ; plafond de 50 000 pièces de ventes par jour inchangé. `0` = aucune prime.
- **Revenir au code d'avant #288** ne rend pas les anciens coûts : mettre d'abord `jamais`.
- **Mesurer** (lecture seule, sans nom) : `node tools/balance/materials-288-watch.js --db /home/ubuntu/Dig/server/data/dig.sqlite`. **Prévoir** :
  `node tools/balance/materials-288-sim.js`.

## Verger du village (#241)

`server/orchard.js` : une plante permanente par parcelle (`village_orchards`), graines trouvées seulement en minant (`orchard_finds`, curseur `orchard_cursors`).
État calculé par `VillageGrid.orchardState` (temps serveur), aucune tâche planifiée. Réglages : panel → 🏡 Mon village → Cultures → 🌳 Verger.

- **Barème de départ** : 0,2 % par bloc ordinaire fini à la main dès 50 m, un jet commun, Nébélis 3 parts / Éclatier 2 parts ; première graine du compte
  garantie au 500e bloc éligible, une fois (0 = désactivée). Terrain : 250 pièces + 5 terre meuble, 30 min. Simulation : `node tools/balance/orchard-241-sim.js`.
- **Arrêt d'urgence** : drapeau `orchard` sur OFF (ni graine, ni action ; arbres montrés, parcelles toujours occupées). **Jamais un retour du code seul** : la version
  d'avant ignore les vergers et laisserait construire ou semer dessus. Pour arrêter seulement les graines : décocher « Graines en minant ».
- **Ajouter une espèce** : une ligne dans `PLANTS`, ses deux `RESOURCES`, `DEFAULTS.plants`, `VillageAssets.ORCHARD` et ses images (`process-assets.js --orchard`),
  `od_of_<id>` dans `village.js`, et au moins un usage de son fruit.
- **Retrait par le joueur** : la ligne reste (`ended_ms`), le terrain redevient libre.

## Magie du mineur (#263, prototype)

- Deux drapeaux distincts : `mining_magic` = partie **réelle**, mode `private`, compte du propriétaire seulement (texte du ticket : jamais d'ouverture globale
  sans revue de la recette) ; `magic_trial` = essai gratuit isolé, ouvert à tous (Paramètres → Bêta → Essais rapides).
- Ouvrir à un testeur : panel → 🧪 Avant-premières → `mining_magic` → comptes autorisés. Arrêt immédiat : mode OFF (sort et atelier fermés, mana, lot en cours et
  bâtiment conservés). Mettre OFF **avant** tout retour arrière du code ; les tables (`magic_players`, `mana_ledger`, `mana_batches`, `spell_casts`) restent.
- Barème : panel → 🏡 Mon village → ⚗️ Alchimie → « ✨ Magie du mineur ». Mesure : `node tools/balance/magic-263-sim.js`.
- Puissance (#300) : part des PV **max** du bloc, 20 % au niveau 1 du joueur (#160), +0,25 point par niveau, 25 % au plus ; 5 mana par sort. Ces quatre valeurs se règlent séparément. Plus de
  recharge ni de limite par bloc : on relance tant qu'il reste du mana. Une relance est refusée, sans débit, tant que la sauvegarde ne montre pas le sort précédent (`spell_pending`).
  Revenir au code d'avant #300 est possible : l'index `idx_spell_casts_block` garde son nom mais n'est plus unique, donc l'ancien serveur démarre sans erreur.
- Un bloc touché par un sort (`block.magic` = n° du dernier sort) n'est jamais un bloc manuel : `Blocks.handBreakCountsManual`, `rage.breakBlock`, `magic.rankDebit`.
- Symbole : `public/js/spellGesture.js`, même fichier dans le navigateur et sur le serveur. Nouveau sort = nouveau modèle ici et nouvelle clé `spell`.
- Tracé direct sur le bloc (#291) : `public/js/blockDraw.js` écoute le bloc sans annuler ni retarder aucun coup ; `DigMagic.wireBlock` applique la règle du sort et passe par
  la même route `/api/magic/cast`. Au doigt, le premier contact reste un coup de pioche ; à la souris, le clic qui clôt un symbole n'en est pas un. Seuils (taille, débord, durée) en tête de
  fichier ; mesure : `node tools/magic/gesture-bench-291.js`. Nouveau symbole = une ligne dans `SpellGesture.GLYPHS` et son cas dans `done` (`magic.js`). Même arrêt : `mining_magic` OFF.

## Bienfaits du climat (#283)

`server/climateEffects.js` : chaque climat #279 change la **durée** des activités lancées ce jour-là (récolte, découverte, plante, puits), figée au lancement. Jamais le
butin, les chances, les coûts, l'énergie, l'XP ni les maladies. Même calendrier (minuit à Bruxelles) et mêmes réglages : panel → 🌡️ Climats et Pharmacie → « Bienfaits et gênes du jour ».

- **Réglages** : un effet par activité et par type ou famille, entier de −20 à +20 %, au moins un bienfait par climat, aperçu en direct. Un changement vaut pour les prochains
  lancements ; ce qui est en cours garde sa durée. Une sortie ne descend jamais sous 70 % de sa durée de base, vitesse et sacoche comprises.
- **Arrêt** : décocher « Bienfaits actifs » et « Gênes actives » (les maladies ont leur propre case). Le drapeau `climates` sur OFF arrête tout : climat, maladies et bienfaits.
- **Retour au code d'avant** : décocher d'abord les deux cases. Les durées déjà figées restent lues par l'ancien code ; seule exception, un arbre dont le cycle avait été
  raccourci (`village_orchards.cycle_fruit_ms`) reprend sa durée normale. Aucune donnée à réparer.
- **Nouvelle plante** : l'ajouter à une famille de `FAMILIES` (un test l'exige). **Écran resté ouvert à minuit** : le lancement est refusé (409 `climate_changed`), rien n'est
  débité et la nouvelle durée s'affiche.
- **Mesure** : `node tools/balance/climate-283-sim.js`. Parcours : `test/e2e/climate-283.e2e.js`.

## Fonderie multi-métaux et Atelier de mécanique (#287)

- **Métaux** (`server/smelting.js`) : or et argent (4 minerais + 1 charbon, 15 min), platine (4 + 1, 20 min, Fonderie niveau 2). Fer inchangé (3 + 1, 15 min). Même file unitaire, même
  stock de sortie borné ; plusieurs métaux prêts se récupèrent ensemble. Pas de cuivre (aucun minerai dans la mine) ; fer météorique non ouvert (trop rare). Aucun lingot ne se vend.
- **Atelier** (`server/mechanics.js`, type `mecanique`, 2×1) : engrenage (1 lingot de fer + 1 d'or, 500 pièces, 10 min), ressort (1 fer + 1 argent, 500, 8 min), axe (1 fer + 1 platine,
  1 000, 12 min). Une fabrication à la fois, 5 pièces par lot au plus. Règles et ingrédients figés au lancement.
- **Usage des pièces : aucun aujourd'hui**, l'écran le dit. Aucune recette existante ne les demande. Exemple envisagé, non décidé : engrenage + ressort + axe → mécanisme de puisage.
- **Régler** : panel → 🏡 Mon village → « Fonte » (coût, durée, niveau, ouverture par métal) et « Atelier de mécanique » ; prix de construction dans le catalogue du village.
- **Arrêt** : fermer un métal dans « Fonte » ; drapeau `mechanics` sur OFF pour l'atelier. Lots, pièces et bâtiments restent conservés.
- **Revenir au code d'avant** : d'abord fermer or, argent et platine, puis `mechanics` OFF, et attendre que les lots de ces métaux soient finis et récupérés. L'ancien code ne connaît
  ni ces lingots ni ce bâtiment ; les lignes restent en base et réapparaissent au retour de cette version.
- **Nouveau métal** : une ligne dans `ITEMS` et `DEFAULTS.recipes`, son image. **Nouvelle pièce** : une ligne dans `PARTS` et `DEFAULTS.parts`, son image, ses noms.
- Parcours : `test/e2e/mechanics-287.e2e.js`.

## Grimoire des voiles et type Esprit (#292)

- **Quête** (`server/grimoire.js`, onglet Collection → Grimoire) : cinq morceaux, un par activité. Minage à la main dès 40 m (1,5 % par bloc ordinaire, garanti au 120e), Épreuves (premières
  réussites et Survie d'au moins une vague, 40 %, garanti à 3), Récoltes (20 %, 6), Découvertes (35 %, 3), cultures et fruits (20 %, 6). Morceau du minage trouvé : chaque série de 250 blocs
  donne un morceau manquant. Au plus 2 morceaux par jour de Bruxelles ; les actions comptent encore et la garantie est servie ensuite.
- **Œuf** : un par compte, écrit avec `grimoire_rites` dans la même transaction (clé d'émission `rite:<page>:<compte>`). La table des incantations survit à la remise à zéro du compte de recette.
- **Durée mesurée** (`tools/balance/grimoire-292-sim.js`) : 3 jours au plus tôt, 7 pour un nouveau qui mine 150 blocs par jour, 14 pour 60 blocs par jour.
- **Régler** : panel → 🧩 Épreuves → « Grimoire des voiles » (chances, garanties, plafond, voie de secours, profondeur ; garantie 0 = source fermée).
- **Type Esprit** : dixième type, neutre (aucune affinité de combat, jamais malade du climat, sceaux universels, vitesse moyenne). La grille du bestiaire du panel compte donc 50 cases, sans
  obligation de remplir celles d'Esprit. Les quotas des neuf autres types ne changent pas.
- **Arrêt** : drapeau `grimoire` sur OFF (plus de morceau, d'onglet ni d'incantation ; morceaux, pages et œufs gardés). **Revenir au code d'avant** : d'abord ce drapeau et `grimoire_trial`
  sur OFF ; les tables et l'espèce restent en base et réapparaissent au retour de cette version.
- **Nouvelle page** : une ligne dans `PAGES`, son édition d'œuf, une image (`tools/creatures/generate-grimoire-page.js`, découpe sans appel payant) et ses noms. Une page se cherche après l'autre.
- Essai rapide : `grimoire_trial`. Parcours : `test/e2e/grimoire-292.e2e.js`.

### Incantation récitée au micro (#293)

- **Drapeau `grimoire_voice`** (public, facultatif) : bouton « Réciter à voix haute » à côté de « Tracer les signes », page assemblée, vraie quête et essai rapide. OFF : seulement les signes,
  rien de perdu ; à couper avant un retour au code d'avant.
- **Moteur** : `public/js/voiceRite.js`, reconnaissance du navigateur, aucun fournisseur ni coût. Sur l'appareil si `SpeechRecognition.available({ processLocally: true })` le permet
  (Chrome et Edge 139+, Firefox 160+, ordinateur seulement) ; sinon service du navigateur, après accord à chaque ouverture de la page ; sinon signes seuls. Chrome Android et
  Safari n'offrent pas la reconnaissance locale (données MDN du 01/01/2027).
- **Vie privée** : ni son, ni texte, ni mode choisi n'arrivent au serveur ; `POST /api/grimoire/ritual` est le même qu'avec les signes. La voix ne prouve rien : le serveur juge la page et l'œuf.
- **Écoute** : 12 s au plus, coupée au succès, à l'arrêt, à l'erreur, onglet caché ou écran quitté. Tolérance : `TOLERANCE` (25 % de lettres fausses par moitié de formule).
- **Nouvelle page** : ajouter `spoken` (cinq langues, deux moitiés séparées par une virgule, mots courants). Parcours : `test/e2e/grimoire-voice-293.e2e.js` (moteur simulé).

## Autels des artisans (#295)

- **Principe** (`server/altars.js`, drapeau `altars`) : un petit édifice par métier, 1×1, un seul par village. Posé, il permet de payer en pièces pour raccourcir la fabrication en cours de SON atelier. Aujourd'hui :
  Autel du bois (`autel_bois`) pour la Scierie, planches et carriole. Construction : 1 000 000 pièces, 20 bois, 5 minerais d'or, et une Scierie déjà posée (`registerBuildNeed`).
- **Prix** : forfait 100 000 + 5 000 par minute réellement retirée, arrondie au-dessus. Formule unique dans `public/js/altar.js`, refaite par le serveur à son heure. Moitié du temps, ou fin. Forfait dû à chaque fois.
- **Garanties** : le joueur envoie le lot, l'échéance, la version du barème et le prix vus. Lot fini, déjà raccourci, barème changé ou prix plus haut : refus, rien n'est débité. Le temps passé à confirmer fait seulement baisser le prix.
- **Hors périmètre, à ne pas ouvrir sans décision** : incubation, sorties, entraînement, événements, quotas, délais, classements. Un lot accéléré (`sawmill_crafts.boosts`) ne compte pas dans la quête hebdomadaire « fabrications ».
- **Régler** : panel → 🏡 Mon village → Niveaux & forge → « Autels des artisans » (forfait, prix par minute, fabrications ouvertes ; version et journal). Coût du bâtiment : onglet Bâtiments.
- **Historique** : `village_ops`, opération `altar_boost` (recette, temps gagné, prix, barème), en ajout seul ; 20 derniers dans le panel, 5 derniers sur l'écran de l'autel.
- **Arrêt** : drapeau `altars` OFF. Autels, lots raccourcis et journal conservés. À faire AVANT un retour au code précédent, qui ne connaît pas ce bâtiment (il réapparaît au retour de cette version).
- **Nouvel autel** : une entrée dans `ALTARS`, `TRADES` (atelier, lot en cours, avance de l'échéance) et `DEFAULTS`, le bâtiment au catalogue (type `altar`), son image, et `_jobOf` dans `village.js`. Pistes, non décidées :
  braises (Fonderie ; attention, les lingots servent à la Forge, donc aux dégâts), essences (Alchimie ; potions de minage à exclure), engrenages (mécanique). Prix plus élevés, à fixer par le propriétaire.
- Chiffrage : `node tools/balance/altar-295-sim.js`. Parcours : `test/e2e/altar-295.e2e.js`.
- Un autel peut servir plusieurs files (`trades`) : l'Autel du bois sert la Scierie et son four (#296). La demande nomme la file (`trade`), la Scierie par défaut.

## Four à charbon de la Scierie (#296)

- **Principe** (`server/charcoal.js`, drapeau `charcoal`) : 3 bois → 1 charbon, 8 min chacun, 20 par lot au plus. Page de la Scierie, file à part (`charcoal_batches`) : planches ou carriole continuent en même temps.
- **Sortie unité par unité** : calcul unique dans `public/js/charcoal.js`, compté depuis la fin du lot. Récupération à tout moment ; `taken` ne fait que monter. L'autel avance la fin, jamais la quantité.
- **Charbon ordinaire** : même identifiant, même stock, journal `inventory_ledger` « crafted », réf. `charcoal:<lot>:<unités>`. Ni bloc miné, ni profondeur, ni classement, ni collection, ni mission de minage. Un lot
  accéléré ne compte pas dans la quête hebdomadaire « fabrications ». Le bois n'est ni vendu ni acheté en boutique : pas de boucle d'achat-revente ; la revente du charbon garde son plafond quotidien.
- **Régler** : panel → 🏡 Mon village → Niveaux & forge → « Four à charbon ». Accélération du four seule : carte « Autels des artisans », case charbon.
- **Arrêt** : drapeau `charcoal` OFF (lots payés récupérables). À faire AVANT un retour au code précédent, qui garde les lots en base sans les montrer.
- Chiffrage : `node tools/balance/charcoal-296-sim.js`. Parcours : `test/e2e/charcoal-296.e2e.js`.

## Niveau du joueur et compétences (#160)

Profil → Compétences. Moteur `server/playerXp.js`, formules partagées `public/js/playerLevel.js`, écran `public/js/playerSkills.js`, panel ⛏ Jeu → ⭐ Niveau du joueur
(`#player-xp`). Drapeau `player_xp`, ouvert une fois par la décision `issue160-player-xp-public-2027-01-02` (GO du 02/01/2027), qui crédite aussi le passé.

- **XP par preuve** : aucun module ne « donne » de l'XP. `sync(userId)` relit les tables du serveur : blocs manuels validés au classement (`season_rankings`, plus haut compte déjà payé
  par saison dans `player_xp_blocks`) et premières fois (`FACTS`, une clé par fait dans `player_xp_facts`). Nouvelle source = une requête de plus dans `FACTS`. Drapeau OFF : rien
  n'est payé ; tout est rattrapé à la réouverture.
- **Barème de départ** : 1 XP par bloc ; 10 par espèce, lieu, collection ou bâtiment ; 5 par première fabrication ou défi. Niveau n → n + 1 : 50 + 25 × (n − 1). 1 point par niveau ;
  le rang r coûte r points. Simulation : `tools/balance/player-xp-160-sim.js` (`--db` en lecture seule, anonyme).
- **Passé non repris** : saisons commencées avant la validation des blocs par le serveur (30/10/2026), car leurs compteurs venaient du navigateur.
- **Compté comme le classement** : un bloc transformé par une rune puis cassé à la main compte ; Auto-Dig, bombe, magie, clé, essai et bloc refusé ne comptent pas. Après une remise à
  zéro admin d'un joueur ordinaire (#75), les blocs de la même saison ne redonnent de l'XP qu'au-delà du compte déjà payé. Le compte de recette (#270) repart de zéro, historique compris.
- **Effets** : `effectOf(userId, id)` est le seul accès des autres modules (0 si verrouillé, en pause ou fermé). Endurance du mineur : capacité de réserve (`capacityPct` de la configuration
  de la pioche), seulement dans une saison commencée à partir de `enduranceFrom` (04/01/2027), jamais en cours de saison. Main experte : nouvelles commandes de planches (Scierie) et de
  pièces mécaniques ; ni carriole, ni charbon, ni planches de l'ancien Atelier d'artisanat. Canalisation : réserve de mana, seulement avec la magie ouverte et le sort appris.
- **Pour #300** : `require('./playerXp').levelOf(userId)` rend le niveau réellement acquis (1 au minimum). Aucun dégât n'est changé par #160.
- **Arrêt** : une compétence → case « Ouverte » du panel (rangs gardés) ; tout → 🧪 Avant-premières → `player_xp` → OFF. Faire cet OFF **avant** tout retour à un code antérieur. Rien n'est
  effacé : XP, niveaux, points et rangs reviennent à la réouverture. Rééquilibrage : « Rendre les points » rembourse exactement une compétence à tous, journalisé.
- **Contrôle** : la ligne ✓ du panel compare XP et points à leur historique (`adminView().broken`).

## Niveaux des bâtiments et emplacements parallèles (#297)

- **Règle** : niveau demandé ≤ niveau **achevé** de la Maison, pour tout bâtiment à niveaux (Forge comprise ; ses améliorations par matériau et les quotas de gameplay n'y sont pas soumis). Seule la
  prochaine amélioration est bloquée : niveaux acquis et travaux en cours restent. Interrupteur : panel → Village → Réglages → « Niveau des bâtiments limité par la Maison » (`village_settings.house_cap`).
- **Emplacements** : effet `slots` du niveau (Camp, Fonderie, Scierie), réglable comme les coûts, durées et stocks dans panel → Village → Niveaux. Baisser `slots` laisse finir et récupérer les travaux au-delà.
  Un niveau de maison ajouté au catalogue ne demande aucun code : ajouter la ligne au tableau du bâtiment.
- **Étendre à un autre atelier (#298)** : `Slots.migrate` + `Slots.pick` + `Slots.capacity` (`server/workSlots.js`), effet `slots` dans `LEVEL_EFFECTS`, `DigSlots.grid` à l'écran.
- **Retour arrière** : d'abord le panel (mettre `slots` à 1 = un seul travail à la fois, règle de la maison décochée). Retour du code : possible, les index gardent leur nom ; l'ancienne version montre les travaux en cours
  l'un après l'autre, sans perte. Mais elle **refuse d'enregistrer** la table de la Fonderie tant qu'elle contient `slots` (panel et bascule de prix #276) : corriger en avant plutôt que revenir après le 04/01.
- **Simulation** : `node tools/balance/building-levels-297-sim.js`. Parcours réel : `test/e2e/building-levels-297.e2e.js` (`DIG_E2E_ONLY=320,pc` pour une partie).
