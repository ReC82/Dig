# Séparation DEV / PROD (#140)

État au 02/01/2027 au soir : **outils intégrés au jeu actuel (GO de Lloyd, 18:28), aucune bascule**. Tant que Lloyd n'a pas donné le GO de bascule, la
production reste `/home/ubuntu/Dig` et les règles de `CLAUDE.md` (#139) s'appliquent sans changement. `DIG_ENV` est absent du serveur actuel : rien n'y change, à part la vitesse.

**Décisions de Lloyd du 02/01/2027** : PostgreSQL obligatoire avant la première ouverture sur play-dig.com (#303), une seule migration réelle · sauvegarde hors du VPS reportée après le
lancement, aucun nouveau S3 ni identifiant · compte GitHub distinct reporté après le lancement · aucun appel d'IA depuis la PROD · 100 joueurs simultanés n'est pas une condition.

| | DEV | PROD |
|---|---|---|
| Machine | serveur AWS actuel, partagé | serveur dédié à DIG!, autre hébergeur |
| Adresse | `dev.<domaine>`, compte personnel demandé par nginx | `<domaine>` ; les anciennes adresses y renvoient |
| Données | fictives (`dev.sqlite`) | joueurs (`dig.sqlite`) |
| E-mails, notifications | impossibles (`DIG_ENV=dev`, imposé par le code) | réels, secrets propres au serveur |
| IA (images, textes) | simulée ; le contenu réel vient du flux éditorial autorisé | aucune, imposé par le code : images et textes arrivent déjà faits dans la version |
| Qui met en service | session de travail, librement | Lloyd seul : GitHub + code de son téléphone |
| Outil | `dig-release -i dig-dev deploy-file …` | `dig-release deploy …`, appelé par GitHub |

## Environnement déclaré : `server/deployEnv.js`

`DIG_ENV` absent = comportement actuel, à l'identique. `production` exige `PUBLIC_BASE_URL` en https et la base `dig.sqlite`. `dev` exige une
base d'un autre nom, coupe e-mails, notifications et IA réels quoi que dise la configuration, affiche « DEV » et interdit l'indexation.
Une configuration incohérente empêche le démarrage. Le domaine n'apparaît que dans la configuration du serveur, jamais dans le code :
adresse canonique, aperçus de partage, liens d'e-mails et origines OAuth en découlent.

## Mettre une version en production, depuis un téléphone

1. **Choisir** : la session de travail annonce la version DEV, les tickets et l'essai à faire.
2. **Préparer** : GitHub → Actions → « 1. Préparer une version » → branche `release/…`, commit en PROD, **tous** les tickets. L'étape échoue si
   un ticket présent n'est pas dans la liste. Elle lance la suite complète, puis publie une archive avec son empreinte.
3. **Essayer cette archive** sur DEV (`dig-release -i dig-dev deploy rc-… <empreinte>` : même fichier, même empreinte).
4. **Valider** : Actions → « 2. Mettre en production » → étiquette, empreinte, tickets, **code à 6 chiffres** → approuver quand GitHub le demande.
5. Le serveur vérifie code et empreinte, sauvegarde la base, bascule, contrôle la santé et revient seul en arrière au moindre échec.

Retour arrière : même écran, action `rollback` et un code. Il change le code, **jamais la base** : les migrations restent en ajout seul.
Le code se périme en 5 min : approuver tout de suite. Arrêt d'urgence sur le serveur : `sudo touch /etc/dig/deploy.disabled`.

### Ne livrer qu'une partie de `develop`

`node scripts/release/lot.js --base <PROD> --head origin/develop` liste les tickets en attente ; `--pick "297"` écrit les commandes pour créer
une branche `release/…` partant de la PROD avec ces seuls tickets. Un conflit signifie une dépendance : l'ajouter au lot et la faire valider, ou
attendre. Après la mise en production, fusionner la branche de version dans `develop`.

## Les verrous, et ce qui les contourne

1. **Code du téléphone**, contrôlé par le serveur PROD. Son secret n'est ni sur GitHub ni sur AWS. C'est le seul verrou qui tient aujourd'hui.
2. **Environnement GitHub `production`** : approbation de Lloyd, clé de mise en service lisible seulement après. Gratuit car le dépôt est public ;
   à revoir si le dépôt devient privé.
3. **Clé SSH bridée** : trois commandes possibles, aucun terminal.

⚠️ **Les sessions de travail utilisent aujourd'hui le compte GitHub de Lloyd, avec les droits d'administrateur.** Elles pourraient donc
approuver elles-mêmes et modifier les protections. **Risque accepté par Lloyd jusqu'après le lancement** : l'approbation GitHub seule ne prouve donc pas son accord, seul le code de son téléphone le prouve, et aucune
session ne doit le demander. Ensuite : un **compte GitHub distinct** pour elles (gratuit), simple collaborateur en écriture, et retirer de la machine AWS le jeton de Lloyd. De même, aucune clé d'administration de la PROD ne doit exister sur AWS.

Réglages GitHub à faire par Lloyd. Le premier est nécessaire avant la première mise en PROD ; les deux autres attendent le compte distinct :

- Settings → Environments → `production` : *Required reviewers* = Lloyd ; *Deployment branches* = `main` ; secrets `PROD_HOST`, `PROD_HOST_KEY`,
  `PROD_DEPLOY_KEY`. Ne pas cocher *Prevent self-review* si Lloyd lance et approuve lui-même.
- Settings → Rules → `main` : pull request obligatoire, 1 approbation, *Require review from Code Owners* avec Lloyd propriétaire de
  `.github/` et `deploy/` (`.github/CODEOWNERS`, déjà écrit), pas de push forcé, aucune exception.
- Réponses au ticket : une session publie sous son propre compte ; seules les réponses du compte de Lloyd valent validation.

## Prochain jalon : préparer le VPS (commandes à lancer par Lloyd)

VPS Contabo reçu le 02/01/2027 (Ubuntu 24.04), play-dig.com et www pointent vers lui. Ce jalon pose un **socle** : SSH durci, pare-feu, outil de mise en
service. **Aucune page web n'est publiée**, aucun joueur n'est déplacé, l'ancien site ne change pas.

**Ne jamais publier** (GitHub, ticket, conversation) : adresse IP, nom interne du serveur, mot de passe, clé privée (fichier sans `.pub`), adresse
`otpauth://`. Deux fenêtres : **[AWS]** = serveur actuel, compte `ubuntu` ; **[VPS]** = Contabo, compte administrateur actuel. Garder la console de secours du
panneau Contabo (VNC) à portée.

**1. [VPS] Diagnostic, lecture seule**

```
curl -fsSL https://codeload.github.com/ReC82/Dig/tar.gz/7782902c320663de18a4cb58da7d7d786faebfd4 | tar xz
cd Dig-*/deploy/vps && bash enroll.sh check
```

Attendu : des « ok » (6 cœurs, 12 Go). Noter la ligne `SHA256:… (ED25519)`.

**2. [AWS] Clé réservée au déploiement**

```
ssh-keygen -t ed25519 -N '' -C dig-aws-deploiement -f ~/.ssh/dig-prod-deploy
cat ~/.ssh/dig-prod-deploy.pub
dig +short A play-dig.com; dig +short AAAA play-dig.com; curl -sI -m 6 https://play-dig.com | head -1
```

Copier la ligne `ssh-ed25519 …` (clé publique). Attendu pour le reste : l'adresse du VPS, aucune adresse AAAA, aucune réponse https : rien n'est publié.
Cette clé lit l'état et propose une version ; **sans le code du téléphone de Lloyd, elle ne peut rien mettre en service**. Elle n'ouvre aucun terminal.

**3. [VPS] Compte personnel et clé de déploiement**

Sur son ordinateur : `ssh-keygen -t ed25519 -f ~/.ssh/dig-prod-perso`, avec une phrase secrète. Puis sur le VPS, une clé publique par fichier :

```
echo 'ssh-ed25519 …clé publique de Lloyd…' > ~/moi.pub
echo 'ssh-ed25519 …clé publique AWS de l’étape 2…' > ~/aws.pub
COMPTE=…            # nom de ton choix, à garder pour toi (à ressaisir dans chaque nouvelle fenêtre)
sudo bash enroll.sh admin "$COMPTE" ~/moi.pub
```

**Vérifier tout de suite dans une nouvelle fenêtre**, sans fermer l'ancienne : `ssh -i ~/.ssh/dig-prod-perso <compte>@play-dig.com`, puis `sudo true`. À la première
connexion, l'empreinte doit être celle de l'étape 1. Ne pas continuer si cela échoue.

**4. [VPS] Socle** (GO donné le 02/01/2027). D'abord à blanc, puis en vrai :

```
S="sudo bash install.sh --role production --domain play-dig.com --deploy-key $HOME/aws.pub --admin-user $COMPTE --socle"
$S --dry-run
sudo systemd-run --unit=ssh-secours --on-active=15min sh -c 'rm -f /etc/ssh/sshd_config.d/05-dig.conf; systemctl reload ssh'
$S
```

L'adresse `otpauth://` s'affiche **une seule fois** : l'ajouter dans l'application d'authentification du téléphone, puis `clear`.
La ligne `ssh-secours` annule seule le durcissement SSH après 15 min. Dans une **nouvelle** fenêtre, se reconnecter avec ce compte ; si tout va bien :
`sudo systemctl stop ssh-secours.timer`.

**5. [AWS] Vérifier la clé de déploiement**

```
ssh -i ~/.ssh/dig-prod-deploy -o IdentitiesOnly=yes digdeploy@play-dig.com status
ssh -i ~/.ssh/dig-prod-deploy -o IdentitiesOnly=yes digdeploy@play-dig.com id
```

Comparer l'empreinte avec l'étape 1 avant de répondre `yes`. Attendu : « version : aucune », puis « commande refusée ».

**6. [VPS] Redémarrage**, une fois `ssh-secours.timer` arrêté : `sudo apt-get update && sudo apt-get -y upgrade && sudo reboot`. Après 2 min, se reconnecter :

```
sudo ufw status; systemctl --failed --no-pager; sudo ss -ltn; ls /var/run/reboot-required 2>/dev/null
```

Attendu : seul le port 22 autorisé, aucun service en échec, rien sur 80 ni 443.

**À répondre dans le ticket** : « socle ok », ou le message d'erreur sans adresse ni nom de serveur.

## Étape 7 : échec de cloud-init au démarrage (constaté le 02/01/2027 sur le VPS)

**Cause.** `cloud-init` applique à **chaque** démarrage les commandes `bootcmd` de l'hébergeur. Elles réactivent root dans le fichier principal de SSH puis
rechargent `sshd`, à un moment où `sshd` n'existe pas encore : code 1, toujours. Le réseau est déjà prêt, et le durcissement du socle (`05-dig.conf`, lu en premier) garde la priorité.

**Correction.** Un seul fichier ajouté, `/etc/cloud/cloud.cfg.d/99-dig-sans-bootcmd.cfg` : la liste des étapes de `cloud-init`, sans `bootcmd`. Tout le reste de
`cloud-init` continue, réseau compris. L'erreur n'est pas effacée : elle cesse au redémarrage parce que sa cause ne s'exécute plus. L'outil n'affiche
jamais le contenu de l'hébergeur et refuse d'agir si `bootcmd` fait autre chose que du SSH (réseau, mot de passe, commande inconnue).

**7. [VPS]** Garder la console VNC à portée, puis :

```
cd ~ && curl -fsSL https://codeload.github.com/ReC82/Dig/tar.gz/9a2b798ccc6705b261f3ec8a1d05c6c495ddc790 | tar xz
cd ~/Dig-9a2b798ccc6705b261f3ec8a1d05c6c495ddc790 && F="sudo python3 -I deploy/vps/cloud-init-fix.py"
$F check
$F apply && sudo reboot
```

`apply` refait les contrôles de `check` et ne redémarre pas si l'un échoue. Après 2 min, se reconnecter :

```
cd ~/Dig-9a2b798ccc6705b261f3ec8a1d05c6c495ddc790 && sudo python3 -I deploy/vps/cloud-init-fix.py verify; systemctl --failed --no-pager
```

Attendu : « cloud-init réparé », aucun service en échec. **Annuler** : même commande avec `undo`, ou depuis la console VNC
`sudo rm /etc/cloud/cloud.cfg.d/99-dig-sans-bootcmd.cfg`, puis redémarrer.

- Écarté : désactiver tout `cloud-init` (retire aussi sa gestion du réseau), modifier les données de l'hébergeur (il peut les réécrire), effacer l'état en échec.
- Si une mise à jour de `cloud-init` ajoute une étape, elle manquera à la liste : `undo` puis `apply`.
- Si l'hébergeur change l'identité de la machine, `cloud-init` rejoue sa première installation et redemande les mots de passe SSH ; le durcissement reste effectif
  (essayé), mais les mots de passe locaux et les empreintes SSH peuvent changer.
- `install.sh` refuse de publier le jeu en PROD tant qu'une étape de `cloud-init` est en échec.
- Banc : `deploy/vps/test-cloud-init.sh`, vraie machine virtuelle redémarrée plusieurs fois.

## Jalon suivant : page de maintenance, certificat, restauration (GO du 02/01/2027)

**Fait par Lloyd le 02/01/2027** (numérotées 7 à 9 dans le ticket ce jour-là). Sur un serveur neuf : après « cloud-init réparé ». Ces commandes publient une page neutre (« Site en préparation »), sans jeu, sans compte et sans donnée. www renvoie vers
l'adresse principale. Ni clé ni nom de compte à redonner : ce que le socle a posé reste en place. Tout se passe sur le **[VPS]**, environ 5 minutes.

**8. Voir à blanc** ce qui sera fait, avec la version téléchargée à l'étape 7 :

```
cd ~/Dig-9a2b798ccc6705b261f3ec8a1d05c6c495ddc790
M="sudo bash deploy/vps/install.sh --role production --domain play-dig.com --www --maintenance --tls certbot --tls-email TON_ADRESSE"
$M --dry-run | tail -20
```

`TON_ADRESSE` est l'e-mail du compte Let's Encrypt (gratuit). Ne pas le publier.

**9. Publier la page** : `$M`, puis vérifier, ici ou depuis un téléphone :

```
curl -sI https://play-dig.com | head -1; curl -sI https://www.play-dig.com | grep -iE '^(HTTP|location)'
sudo ufw status; systemctl --failed --no-pager; systemctl list-timers certbot.timer dig-watch.timer --no-pager
```

Attendu : `503` (code normal d'une page de maintenance), `301` vers `https://play-dig.com/`, ports 22, 80 et 443, aucun service en échec. Si le certificat est refusé, rien
n'est perdu : corriger le DNS et relancer `$M`, sans insister (5 échecs par heure au plus).

**10. Essai de restauration** sur une base fictive : `sudo bash deploy/vps/restore-drill.sh`. Attendu : « restauration réussie ». Tout est effacé ensuite. `better-sqlite3` est compilé sur
place (aucun module prêt à l'emploi pour notre version de Node) : `make`, `g++` et `python3` sont posés par le socle, ou par l'essai s'ils manquent. Le jeu en service arrive déjà compilé.

**À répondre** : « maintenance ok », et la ligne « restauration réussie ».

**Revenir en arrière** : `sudo systemctl disable --now nginx`, puis `sudo ufw delete allow 80/tcp` et `sudo ufw delete allow 443/tcp`. Plus aucune page n'est publiée.

## Mesure de charge sur le VPS

**Mesure du 02/01/2027 (version f9bf114, 1 cœur) : dépassée.** p95 de 854, 2 968 et 6 283 ms à 50, 100 et 150 joueurs, 2 732 ms à 100 joueurs pendant 12 min ; 0 erreur 5xx, base intacte.
Cause et corrections : section « Ce que la mesure du VPS a montré ».

**Session unique du propriétaire.** Une commande fait tout : correction de cloud-init (étape 7 ci-dessus), redémarrage, vérification, puis mesure de la première bêta : 10 joueurs 2 min, 20 joueurs 5 min avec clôture de saison et sauvegarde. Garder la console VNC à portée.

```
cd ~ && curl -fsSL https://codeload.github.com/ReC82/Dig/tar.gz/9a2b798ccc6705b261f3ec8a1d05c6c495ddc790 | tar xz
sudo bash ~/Dig-9a2b798ccc6705b261f3ec8a1d05c6c495ddc790/deploy/vps/session.sh 9a2b798ccc6705b261f3ec8a1d05c6c495ddc790 10:120 20:300
```

Ensuite : `sudo cat /root/dig-session.txt`. C'est terminé quand la dernière ligne commence par « FIN ». Sans adresse ni nom de serveur, donc publiable.

Si un contrôle de cloud-init échoue, rien n'est modifié : ni redémarrage, ni mesure. Si cloud-init est déjà réparé, la mesure part sans redémarrer. La suite après redémarrage ne part qu'une fois et s'efface.

**Plus tard, avant d'élargir vers 100 joueurs** (pas pour la première bêta) : même commande sans `10:120 20:300`, avec `--compare f9bf11468b80061fc04770ca94e881f87357acf0`, environ 40 min. Ordre : calibrage de la machine ; ancienne puis nouvelle version, 100 joueurs à 1 cœur, sur la même machine ; 50, 100 et 150 joueurs avec le réglage de la PROD ; 100 joueurs avec la
sonde (où passe le temps, non jugé) ; 100 joueurs pendant 15 min avec clôture de saison et sauvegarde. Elle refuse de tourner dès qu'un jeu est installé, n'écoute qu'en local, laisse la page de
maintenance en place et désinstalle tout. Mesure seule : `tools/load/bench-vps.sh`.

Lire la ligne « machine » : « cœurs ensemble » nettement sous 50 % = cœurs partagés avec d'autres clients, même si « vol CPU » affiche 0. À refaire si #303 change de moteur de base.

### Ce que la mesure du VPS a montré

Le jeu tourne sur **un seul cœur**, quel que soit le nombre de cœurs du serveur : c'est le fonctionnement de Node. Les autres servent à nginx, au ramasse-miettes, au disque et, désormais, aux
mots de passe. Ce qui compte est donc le calcul demandé à ce cœur par requête. Sur le VPS, il coûtait environ 25 à 35 ms, contre 4 à 10 ms sur GitHub : le cœur saturait, et les requêtes attendaient leur tour.

| Goulot (ancienne version) | Correction |
|---|---|
| Ordres SQL recompilés à chaque appel, 568 par sauvegarde de partie | gardés compilés (`server/stmtCache.js`), 314 par sauvegarde |
| 16 transactions et 6 écritures isolées par sauvegarde | une seule (`oneCommit`) : la réponse part après l'enregistrement, une étape en échec s'annule seule |
| Catalogues entiers recopiés, formateurs de date recréés à chaque appel | lecture partagée et gelée (`readPublished`), formateurs gardés (`server/dateFormat.js`) |
| Fichier de session réécrit, disque attendu, à chaque requête | au plus toutes les 10 min par session (`server/sessionTouch.js`) |
| Mot de passe calculé dans le fil du jeu, qui bloquait tout le monde | calculé dans un fil à part (`server/passwords.js`), mêmes empreintes |

Aucune règle du jeu, aucune donnée ni aucun format ne change.

Banc GitHub, 100 joueurs, 40 s. « Cœur lent » : jeu limité à un quart de cœur, par tranches de 5 ms, pour imiter le VPS. Trois valeurs : trois passages, sur des machines différentes.

| | p95 avant | p95 après |
|---|---|---|
| Cœur lent, 50 joueurs | 695 / 601 / 658 ms | 56 / 271 / 75 ms |
| Cœur lent, 100 joueurs | 864 / 4 436 / 1 725 ms | 133 / 174 / **925** ms |
| Cœur normal, 100 joueurs | 166 / 54 / 26 ms | 11 / 9 / 10 ms |
| Cœur normal, 300 joueurs | non refait | 20 ms, puis 13 ms |

**Limites.** Imiter un cœur lent n'est pas le VPS : ces chiffres montrent un net progrès, pas que le VPS tient 100 joueurs. Le troisième passage reste au-dessus de 300 ms à 100 joueurs sur cœur lent. La cause exacte de la lenteur du VPS (processeur ou cœurs partagés) n'est pas connue ; le
calibrage la montrera. L'arrivée groupée reste lente sur un cœur lent : 100 joueurs en 25 s attendent jusqu'à 44 s dans l'imitation, où les mots de passe partagent le même quart de cœur.

**Écarté ou sans effet.** Disque : SQLite n'attend pas le disque à chaque enregistrement (WAL, `synchronous` = 1), et 20 ms ajoutées à chaque écriture forcée ne changent presque rien. nginx : 1 % d'un
cœur. Générateur : deux cœurs à lui. Plusieurs processus Node : inutile à ce stade, et risqué avec des minuteries et caches en mémoire.

## Première bêta : GO / NO-GO

Arbitrage de Lloyd du 02/01/2027 : **100 joueurs simultanés n'est plus une condition de la première bêta**. Première vague : 10 à 20 personnes. Objectif lundi 04/01, sans date
promise. La bascule vient **après** le changement de saison et le reset #266 (lundi 01:00), jamais pendant.

| Condition | État au 02/01 au soir | Qui |
|---|---|---|
| **PostgreSQL** : jeu adapté, mêmes résultats qu'avec SQLite, sauvegarde et restauration essayées | à faire, chemin critique | session, #303 |
| cloud-init réparé, SSH durci après redémarrage | en attente du résultat de la session unique | Lloyd, commande déjà donnée |
| 10 puis 20 joueurs sur le VPS avec SQLite : point de comparaison | même résultat | même commande |
| 10 puis 20 joueurs sur le VPS avec PostgreSQL : jouable, pas de 5xx répétée, base intacte, p95 noté | après #303 | Lloyd, une commande |
| Branche intégrée au jeu actuel | GO donné | session |
| Migration des joueurs vers PostgreSQL | répétée avec SQLite seulement (431 tables, 8 comptes identiques, 22 s) : à refaire | session, #303 |
| Secrets de la PROD, adresses de retour des connexions | à saisir, liste ci-dessous | Lloyd seul |
| Essai complet sur la PROD encore vide (liste ci-dessous) | à faire | Lloyd et session |
| Inscriptions en mode « invitation » (elles sont **ouvertes** aujourd'hui) | à régler, panel → Bêta | Lloyd |
| Page de confidentialité : contact de l'éditeur (vide), hébergeur (Amazon écrit en dur) ; règle de la bêta (vide) | à compléter | Lloyd pour les textes, session pour l'hébergeur |
| DEV protégé par mot de passe | script prêt | à la bascule, avant de relancer la file |

**Ce qui n'est plus demandé avant la première bêta** : copie des sauvegardes hors du VPS, compte GitHub distinct, 100 joueurs simultanés.

**Risque résiduel, sauvegardes.** Au lancement, la PROD n'a que des sauvegardes locales. Si le VPS est perdu (panne de disque, compte Contabo fermé, effacement), **toute la progression depuis la bascule est
perdue** : il ne resterait que la base d'origine gardée sur AWS. À faire tôt après le lancement, avec un GO distinct. D'ici là, ne supprimer aucune sauvegarde AWS.

**NO-GO** : panne, erreurs 5xx répétées, anomalie de base, accès non protégé, sauvegarde ou retour arrière non prouvé. **Risque que Lloyd peut accepter** : une latence modérée et notée.

**Élargir** : vers 30 puis 100 joueurs simultanés seulement après une mesure réussie à ce niveau et 48 h sans 5xx ni anomalie. Ne pas annoncer 100 avant. Suspendre les inscriptions : panel → Bêta → « fermé » ;
les comptes existants continuent de jouer.

## Moteur de base : PostgreSQL avant l'ouverture (#303)

Décision de Lloyd du 02/01/2027, 18:32 UTC. `install.sh` **refuse de publier le jeu en PROD sur SQLite** ; seul le banc, sur machine jetable, le peut (`DIG_BENCH_SQLITE`). Le jeu actuel sur AWS reste en SQLite jusqu'à la bascule.

**Ampleur**, comptée dans `server/` : environ 3 000 ordres SQL dans 140 fichiers, 490 transactions, près d'un millier de tournures propres à SQLite (dates, `INSERT OR IGNORE`, numéros automatiques, `PRAGMA`), et 296
fichiers de test sur 414 qui touchent la base. Tout est synchrone aujourd'hui, PostgreSQL ne l'est pas : les fonctions qui appellent la base changent aussi, et deux requêtes d'un même joueur pourront alors se croiser.

**Chemin commun #303 / #140, une seule migration réelle**

1. #303 : accès à la base et transactions adaptés, par lots, sur une branche ; suite complète verte sur PostgreSQL ; données converties et comparées table par table sur une copie.
2. #140 : adapter au nouveau moteur les fichiers ci-dessous, puis retirer le refus de SQLite, devenu inutile.
3. Une candidate unique, essayée sur DEV avec PostgreSQL, puis mesurée sur le VPS à 10 et 20 joueurs.
4. PROD installée vide, secrets saisis, essai complet.
5. GO de bascule, code du téléphone, migration, DNS.

| À adapter (#140) | Pourquoi |
|---|---|
| `install.sh` | poser PostgreSQL en local, jamais exposé ; compte du jeu sans droit d'administration ; unité de sauvegarde |
| `dig-release` | sauvegarde vérifiée avant chaque mise en service |
| `scripts/backup-db.js`, `scripts/restore-db.js`, `restore-drill.sh` | format et restauration PostgreSQL |
| `migrate-data.sh` | import dans PostgreSQL, empreintes indépendantes du moteur |
| `deployEnv.js`, `dig-watch` | la PROD exige le nouveau moteur ; surveiller son service |
| `tools/load/seed.js`, `check.js` | joueurs fictifs et contrôle d'intégrité |

nginx, certificats, SSH, code du téléphone et archives n'en dépendent pas.

## Installer la PROD

Serveur attendu : Ubuntu 24.04 ou Debian 12/13, x86-64, KVM, accès SSH. Rien ne dépend de l'hébergeur.

1. Socle et page de maintenance posés. Relancer sans `--maintenance` publie le jeu à la place de la page ; `--deploy-key` se répète pour garder la clé AWS et ajouter celle de GitHub.
2. Depuis `deploy/vps` :
   `sudo bash install.sh --role production --domain <domaine> --www --old-domain dig.lodygames.com --old-domain dig.lodylands.com --deploy-key deploy.pub --admin-user <compte> --tls selfsigned --dry-run`, puis sans `--dry-run`.
   Le certificat provisoire permet de tout essayer avant le DNS des anciennes adresses ; ne l'utiliser qu'en essai local si la page publique doit rester en place. L'adresse `otpauth://` affichée **une seule fois** s'ajoute à l'application d'authentification.
3. Saisir les secrets : section suivante.
4. Après le lancement seulement (décision du 02/01) : copie des sauvegardes hors machine, `/etc/dig/backup.env` (`DIG_BACKUP_OFFSITE_CMD`, bucket, identifiants dédiés sans droit de suppression).
   Le rôle AWS actuel n'existe pas chez un autre hébergeur. Alertes : `ALERT_CMD` dans `/etc/dig/watch.env`.
5. Mettre une première candidate en service, puis essayer le parcours joueur **avant** d'importer les joueurs. La mesure de charge se fait avant l'étape 2 : elle refuse de tourner si un jeu est installé.

### Secrets à préparer (Lloyd seul)

À rassembler dès maintenant dans ton gestionnaire de mots de passe. **Jamais dans GitHub, un ticket ou une conversation.** Rien à saisir avant que la PROD soit installée avec PostgreSQL.

| Secret | Où l'obtenir | Obligatoire |
|---|---|---|
| Accès au panel : `ADMIN_SECRET` | à créer, 32 caractères au moins, différent d'AWS | oui |
| E-mails : `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | la boîte d'envoi déjà utilisée par le jeu | oui |
| Google : `SOCIAL_LOGIN`, `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET` | la même application Auth0 qu'aujourd'hui, pour garder les liaisons existantes | oui si des joueurs l'utilisent |
| Discord : `DISCORD_LINKING_ENABLED`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | portail Discord | seulement si tu l'ouvres |
| Clé OpenAI | **aucune** : la PROD n'appelle pas l'IA | non |

Adresses de retour à **ajouter** (sans retirer les anciennes) : Auth0 `https://play-dig.com/api/auth/social/callback`, Discord `https://play-dig.com/api/discord/callback`. Le détail de chaque réglage est dans `docs/OPERATIONS.md`.

### Essai complet sur la PROD vide

Sur téléphone puis sur PC, avec un compte neuf, **avant** d'importer les joueurs :

1. Inscription sans invitation refusée, puis acceptée avec un lien d'invitation ; e-mail de confirmation reçu, lien vers play-dig.com.
2. Miner 20 blocs, recharger la page, se déconnecter, se reconnecter sur l'autre appareil : même partie.
3. Mot de passe oublié, connexion Google, signalement d'un problème reçu dans le panel.
4. Panel fermé sans le secret ; atelier d'icônes : IA indisponible.
5. Panel → Bêta → « fermé » : inscription refusée, le compte d'essai joue encore.
6. Redémarrage du serveur : le jeu revient seul. Mise en service d'une seconde version, puis retour à la précédente avec un code du téléphone.

Un échec des points 1, 2, 4 ou 6 est un NO-GO.

DEV sur AWS : `--role dev --instance dig-dev --domain dev.<domaine> --port 3100 --shared-host`, puis une ligne par personne dans
`/etc/dig-dev/htpasswd`. Aucun paquet, pare-feu ou réglage SSH des autres projets n'est touché.

## Bascule

Choisir un créneau calme, jamais un lundi à 01:00 (changement de saison). Préparer la veille : PROD installée, testée et restaurée une fois ;
durée de vie DNS à 300 s ; adresses de retour ajoutées chez Auth0, Discord et X ; message aux joueurs.

1. **Arrêter** le jeu sur AWS : `sudo systemctl disable --now dig dig-backup.timer`. Plus aucune écriture possible : pas de double base.
2. `migrate-data.sh export`, transfert SSH, `migrate-data.sh import` : empreinte de **chaque table** comparée, base et clé des notifications.
3. Démarrer la PROD, vérifier comptes, classement et stocks avec l'adresse forcée sur son propre poste.
4. Changer le DNS des trois adresses vers la PROD, puis certificats : `install.sh … --www --tls certbot --tls-email <adresse>` (le certificat est étendu aux anciennes adresses).
5. Dans le panel : domaine autorisé de la publicité. Vérifier un e-mail, une connexion Google et un lien de parrainage.
6. Adapter les consignes de DIGORCH (texte ci-dessous) **avant** de relancer la file.

**Revenir en arrière** : avant la réouverture aux joueurs, il suffit de redémarrer AWS et de rendre le DNS. Après, les nouvelles parties sont sur
la PROD : exporter la PROD et la réimporter, ne jamais redémarrer l'ancienne base telle quelle. Garder l'ancienne base intacte 30 jours.

### Ce que les joueurs verront

- **Inscrits** : une reconnexion ; partie, classement et achats intacts.
- **Invités** : la page de l'ancienne adresse propose « Continuer ma partie » et la transmet. Elle n'efface rien et ne remplace jamais une partie.
- **Application installée** : à réinstaller depuis la nouvelle adresse. **Notifications** : à réactiver.
- **Liens** de parrainage, de confirmation et de mot de passe : conservés.

## Nouvelle règle, à coller dans `CLAUDE.md` le jour de la bascule

> ## DEV libre, PROD sur validation de Lloyd (#140, remplace les règles de mise en service de #139)
>
> - Une session développe, teste et met en service **sur DEV seulement**. Elle rapporte commit, tests, tickets et essai à faire sur DEV.
> - **Aucune** correction, amélioration, fonctionnalité, configuration ou décision appliquée au démarrage n'arrive en PROD sans validation écrite de
>   Lloyd portant sur **une version précise et la liste exhaustive de ses tickets**. Une urgence suit le même chemin, avec un lot d'un seul ticket.
> - « GO » sur un ticket autorise le développement et DEV, pas la PROD. Fusionner dans `develop` ou `main` ne met rien en PROD.
> - Une session ne demande, ne lit et n'utilise jamais les clés ou codes de la PROD, n'approuve pas un environnement GitHub, ne modifie pas ses
>   protections et ne lance pas « 2. Mettre en production ».
> - Statuts : **SUR DEV, à valider** · **VALIDÉ, à mettre en production** · **EN PRODUCTION** (commit servi). Changelog joueur et annonces : à
>   l'arrivée en PROD seulement.
> - Restent valables : modes BÊTA et TEST, exceptions, tests, sauvegardes, retour arrière.

Consignes de la file (`/opt/dig-orch`, propriétaire seul) : supprimer l'avance rapide de `main` et `scripts/deploy.sh` vers la production ;
remplacer « LA PRODUCTION » par « DEV » ; donner le compte GitHub distinct.

## Test de charge

`tools/load` : joueurs fictifs, à travers nginx et TLS, sur une machine jetable. `run.js` refuse toute autre adresse que la machine locale.
Relancer : Actions → « Banc serveur PROD (#140) ». Le même fichier teste l'installation complète d'un serveur vierge (`deploy/vps/test-vps.sh`).
