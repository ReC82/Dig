# Séparation DEV / PROD (#140)

État : **préparé sur la branche `feature/140-separation-dev-prod`, rien d'activé**. Tant que Lloyd n'a pas donné le GO de bascule, la
production reste `/home/ubuntu/Dig` et les règles de `CLAUDE.md` (#139) s'appliquent sans changement.

| | DEV | PROD |
|---|---|---|
| Machine | serveur AWS actuel, partagé | serveur dédié à DIG!, autre hébergeur |
| Adresse | `dev.<domaine>`, compte personnel demandé par nginx | `<domaine>` ; les anciennes adresses y renvoient |
| Données | fictives (`dev.sqlite`) | joueurs (`dig.sqlite`) |
| E-mails, notifications, IA | impossibles (`DIG_ENV=dev`, imposé par le code) | réels, secrets propres au serveur |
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
approuver elles-mêmes et modifier les protections. Avant la bascule, il faut un **compte GitHub distinct** pour elles (gratuit), simple
collaborateur en écriture, et retirer de la machine AWS le jeton de Lloyd. De même, aucune clé d'administration de la PROD ne doit exister sur AWS.

Réglages GitHub à faire par Lloyd, après création du compte distinct :

- Settings → Environments → `production` : *Required reviewers* = Lloyd ; *Deployment branches* = `main` ; secrets `PROD_HOST`, `PROD_HOST_KEY`,
  `PROD_DEPLOY_KEY`. Ne pas cocher *Prevent self-review* si Lloyd lance et approuve lui-même.
- Settings → Rules → `main` : pull request obligatoire, 1 approbation, *Require review from Code Owners* avec Lloyd propriétaire de
  `.github/` et `deploy/` (`.github/CODEOWNERS`, déjà écrit), pas de push forcé, aucune exception.
- Réponses au ticket : une session publie sous son propre compte ; seules les réponses du compte de Lloyd valent validation.

## Enrôler le VPS (à faire par Lloyd, sur ordinateur)

Commandé le 02/01/2027 (domaine acheté) : Contabo Cloud VPS 6 (6 vCPU, 12 Go annoncés), domaine play-dig.com. **Rien de secret ne va dans GitHub, un ticket ou une
conversation** : ni mot de passe, ni clé privée (fichier sans `.pub`), ni adresse `otpauth://`. Une clé publique et une empreinte peuvent y aller.

**Étape 1, accès et vérification (5 min)**

1. Panneau Contabo : double authentification ; système **Ubuntu 24.04**, sans panneau d'administration ajouté.
2. Sur son ordinateur : `ssh-keygen -t ed25519 -f ~/.ssh/dig-prod` (choisir une phrase secrète).
3. Ouvrir la console du serveur dans le panneau (VNC), se connecter, puis taper `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Noter `SHA256:…`.
4. Depuis l'ordinateur : `ssh root@<adresse>`. Répondre `yes` **seulement si** l'empreinte affichée est identique.
5. Récupérer les outils à la version annoncée, puis contrôler la machine livrée (lecture seule) :
   ```
   curl -fsSL https://codeload.github.com/ReC82/Dig/tar.gz/72ca036bd32cc3b21623a555b934afe963de7a46 | tar xz && cd Dig-*/deploy/vps && bash enroll.sh check
   ```
   Répondre dans le ticket : lignes « ok / ATTENTION » et adresse IP, rien d'autre.

**Étape 2, mesure sur le serveur encore vide (facultative mais recommandée)**

Après GO, `bash enroll.sh bench-access <clé publique du banc> 6` ouvre 6 h d'accès à la session de travail. Elle refait le banc avec des joueurs
fictifs. Ensuite, **réinstaller Ubuntu depuis le panneau** : l'accès, la clé et les essais disparaissent. L'empreinte change : refaire 1.3 et 1.4
(`ssh-keygen -R <adresse>` enlève l'ancienne).

**Étape 3, installation définitive, par Lloyd seul**

1. Copier sa clé publique sur le serveur (`scp ~/.ssh/dig-prod.pub root@<adresse>:`), puis `bash enroll.sh admin <compte> ~/dig-prod.pub`.
2. **Sans fermer la fenêtre**, vérifier dans une autre : `ssh -i ~/.ssh/dig-prod <compte>@<adresse>`, puis `sudo true`.
3. Installer (section suivante). `--admin-user` coupe alors les mots de passe et la connexion directe de root.
4. Clé de mise en service : `ssh-keygen -t ed25519 -N '' -f deploy` sur son ordinateur ; `deploy.pub` au serveur (`--deploy-key`), `deploy` dans le
   secret GitHub `PROD_DEPLOY_KEY`, l'empreinte complète du serveur (`ssh-keyscan -t ed25519 <adresse>`) dans `PROD_HOST_KEY`. Effacer ensuite `deploy`.

La session de travail n'a donc jamais de clé du serveur définitif.

**Moteur de base.** Le choix SQLite ou PostgreSQL appartient à #303. Tout ce qui dépend du moteur est à ces endroits : option `--db` et unité de
sauvegarde (`install.sh`), sauvegarde avant bascule (`dig-release`), `scripts/backup-db.js`, `migrate-data.sh`, `tools/load/seed.js` et `check.js`.
Le reste (nginx, TLS, SSH, validation, archives, DEV, banc) n'en dépend pas. `--db postgres` est refusé tant que le jeu ne sait pas s'en servir. Si
#303 retient PostgreSQL : une seule bascule, directement vers le nouveau moteur, et le banc à refaire.

## Installer la PROD

Serveur attendu : Ubuntu 24.04 ou Debian 12/13, x86-64, KVM, accès SSH. Rien ne dépend de l'hébergeur.

1. Étapes 1 et 3 ci-dessus faites.
2. Depuis `deploy/vps` :
   `sudo bash install.sh --role production --domain <domaine> --old-domain dig.lodygames.com --old-domain dig.lodylands.com --deploy-key deploy.pub --admin-user <compte> --tls selfsigned --dry-run`, puis sans `--dry-run`.
   Le certificat provisoire permet de tout essayer avant le DNS. L'adresse `otpauth://` affichée **une seule fois** s'ajoute à l'application d'authentification.
3. Compléter `/etc/dig/dig.env` : `ADMIN_SECRET`, `SMTP_*`, `MAIL_FROM`, OAuth. Nouveaux secrets, pas ceux d'AWS.
4. Copie des sauvegardes hors machine : `/etc/dig/backup.env` (`DIG_BACKUP_OFFSITE_CMD`, bucket, identifiants dédiés sans droit de suppression).
   Le rôle AWS actuel n'existe pas chez un autre hébergeur. Alertes : `ALERT_CMD` dans `/etc/dig/watch.env`.
5. Mettre une première candidate en service, puis refaire `tools/load` sur cette machine **avant** d'y importer les joueurs.

DEV sur AWS : `--role dev --instance dig-dev --domain dev.<domaine> --port 3100 --shared-host`, puis une ligne par personne dans
`/etc/dig-dev/htpasswd`. Aucun paquet, pare-feu ou réglage SSH des autres projets n'est touché.

## Bascule

Choisir un créneau calme, jamais un lundi à 01:00 (changement de saison). Préparer la veille : PROD installée, testée et restaurée une fois ;
durée de vie DNS à 300 s ; adresses de retour ajoutées chez Auth0, Discord et X ; message aux joueurs.

1. **Arrêter** le jeu sur AWS : `sudo systemctl disable --now dig dig-backup.timer`. Plus aucune écriture possible : pas de double base.
2. `migrate-data.sh export`, transfert SSH, `migrate-data.sh import` : empreinte de **chaque table** comparée, base et clé des notifications.
3. Démarrer la PROD, vérifier comptes, classement et stocks avec l'adresse forcée sur son propre poste.
4. Changer le DNS des trois adresses vers la PROD, puis certificats : `install.sh … --tls certbot --tls-email <adresse>`.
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
