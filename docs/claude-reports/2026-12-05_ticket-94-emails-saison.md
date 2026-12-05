# Ticket #94 — [P0] E-mails automatiques de début et de fin de saison : rappel des images et classement intégral (premier test fin S49)

Lien : https://github.com/ReC82/Dig/issues/94

## Mise à jour du 05/12/2026

### 1. État réel

**Déployé en production (SHA `109efaa`, 05/12/2026 17:28 Bruxelles) — en attente de recette. E-mail de TEST réellement envoyé (SMTP `250 2.0.0 Ok: queued`) ; premier envoi automatique : fin S49 / début S50, lundi 07/12 vers 01:00–01:02.**

Classement : **Bloquant MVP** (demande P0 du propriétaire, échéance fin S49).

### 2. Résultat visible

À partir de la clôture de la S49 (lundi 07/12, vers 01:00 à Bruxelles), le serveur du jeu envoie
**deux e-mails par saison hebdomadaire**. Ils partent **uniquement à l'adresse administrateur déjà
configurée**, celle qui reçoit les e-mails DIGORCH. Aucun joueur ne reçoit d'e-mail.

1. **Fin de saison**, envoyé juste après la clôture réelle et le figement du classement :
   - sujet : `[DIG!] Fin de saison — Saison 49-2026 « 🎁 La Saison de Saint-Nicolas » — classement intégral (N joueurs classés)` ;
   - **classement intégral**, sans top tronqué : rang, pseudo, blocs détruits manuellement et
     validés par le serveur (critère #73, Auto-Dig exclu), ligue, rang dans la ligue, départage
     (affiché seulement en cas d'égalité : date à laquelle le total a été atteint) et profondeur
     (pour information) ;
   - à part et **sans rang** : les participants non classés (motif) et les **comptes sans
     participation** (« aucune activité », « Auto-Dig seulement »…) ;
   - totaux, promotions de ligue de la clôture, empreinte du snapshot serveur ;
   - présentation : tableau HTML, version texte et fichier **CSV joint** avec les mêmes lignes.
     Aucune adresse e-mail ni aucun identifiant secret, et aucune mention de prix.
2. **Début de saison**, envoyé dès l'activation de la nouvelle saison par la rotation :
   - nom et thème, dates en heure de Bruxelles ;
   - état de la collection de 7 objets (publiée, objets trouvables) ;
   - **nombre d'images à générer** et liste des objets, avec le lien direct vers l'atelier
     (`https://dig.lodygames.com/admin/#icons`) ;
   - rappel : sans image, les objets restent trouvables avec leur emoji. L'envoi n'attend jamais
     la génération des visuels.

Le panel admin affiche aussi une nouvelle fiche, **Ligues & Saisons → Saison en cours →
« E-mails de saison »**. Elle montre :

- l'état de l'envoi, avec le destinataire masqué ;
- le journal de chaque e-mail : création, type, saison, nombre de joueurs inclus, état (à envoyer,
  envoyé, échec), essais, code de réponse SMTP ou erreur réduite à son code ;
- un bouton **« Envoyer un e-mail de TEST (pas la clôture) »**, limité à un envoi toutes les 5 min ;
- un bouton **« Réessayer »** pour un e-mail en échec.

### 3. Aperçu réel sur la copie de la base de production

Simulation de la vraie clôture S49 → S50 sur une **copie** de la base (horloge réglée au
07/12 01:00:40) :

```
[DIG!] Fin de saison — Saison 49-2026 « 🎁 La Saison de Saint-Nicolas » — classement intégral (3 joueurs classés)
Clôturée le : 2026-12-07 01:00:40 (UTC+1) · classement figé le 2026-12-07 01:00:40 (UTC+1)
Joueurs classés : 3 · participants non classés : 0 · comptes sans participation : 3 · blocs manuels validés (total) : 484
CLASSEMENT INTÉGRAL (3) … 3 lignes (pseudo, blocs, ligue, rang en ligue, profondeur)
COMPTES SANS PARTICIPATION (3, sans rang) …
PROMOTIONS DE LIGUE À LA CLÔTURE : Mimosa → Bronze : 1/3 promu(s)

[DIG!] Début de saison — Saison 50-2026 « 🕳️ Grottes et dés » — 7 images à générer
Collection de la semaine : 🎲 Le Butin des Grottes et des Dés — PUBLIÉE et active (7/7 trouvables) — 0/7 avec image définitive
À FAIRE : générer 7 images (atelier : 7 à générer) → https://dig.lodygames.com/admin/#icons
```

(Les chiffres seront ceux du snapshot réel du 07/12 : la partie continue d'ici là.)

### 4. Collection S49 : publiée, mais tardivement

Constaté dans le journal du catalogue (`collection_catalog_audit`) :

- la collection « 🎁 Le Chemin de Saint-Nicolas » (7 objets) a été **publiée le 05/12/2026 à
  13:26** (Bruxelles), soit le **6e jour d'une saison de 7 jours** (décision #39 du 05/12) ;
- avant cette date, la série était en brouillon et les objets n'étaient pas trouvables ;
- état au 05/12 vers 17:00 : 7/7 objets trouvables, 2/7 avec une image définitive (5 à générer) ;
- par contre, la collection S50 « Grottes et dés » est publiée depuis le 04/12 19:13 : elle
  sera active dès le début de la saison, avec 0/7 image à ce jour.

### 5. Fonctionnement et fiabilité

- **Déclenchement côté serveur** : à chaque passage du planificateur des saisons (toutes les
  minutes), après la rotation, le figement du classement, les points et les thèmes. Il n'y a pas
  de cron indépendant. L'e-mail de fin n'est préparé que si la saison est close **et** son
  snapshot existe. Le classement provient donc du snapshot figé, jamais des valeurs en direct de
  la nouvelle saison.
- **Heure de clôture réelle** : S49 se termine le `2026-12-06 23:59:59` UTC, soit le 07/12 à
  00:59:59 à Bruxelles. La rotation la clôt dans la minute qui suit, puis l'e-mail de fin et
  celui de début de S50 partent au passage suivant. Aucune clôture n'est anticipée ni forcée.
- **Un seul e-mail de chaque type par saison** : clé unique (`end:<saison>`, `start:<saison>`)
  dans la table `season_mail_outbox`. Le contenu est figé à la mise en file : un réessai renvoie
  exactement le même e-mail.
- **File persistée** : états « à envoyer », « envoyé » et « échec ». La réservation est atomique
  avant chaque envoi. En cas d'erreur SMTP, nouvel essai après 1, 2, 5, 10, 15, 30 puis 60 min,
  avec 30 essais au plus, puis « échec » (réessai possible depuis le panel).
- **Reprise après redémarrage** : un envoi interrompu par un arrêt est repris après 10 min.
  Dans ce cas rare (arrêt entre l'acceptation SMTP et l'écriture en base), un doublon reste
  possible, comme pour DIGORCH.
- **Mise en service** : le premier passage enregistre l'instant de mise en service. Les saisons
  closes ou ouvertes avant cet instant ne génèrent **aucun** e-mail : pas de rafale pour les
  saisons 1 à 48, et pas d'e-mail de « début » pour S49, déjà commencée.
- **Transport** : réutilisation du **fichier SMTP administrateur existant**, celui de PlugAdmin
  qu'utilise déjà DIGORCH (même serveur, même expéditeur, même destinataire, SMTPS). Ce fichier
  est :
  - lu sur place à chaque envoi, jamais copié, affiché ni journalisé ;
  - accessible parce que le jeu tourne sous le même utilisateur système ;
  - utilisé sans aucun nouveau secret ni modification de configuration.

  Le SMTP « joueurs » du jeu (#43, `mail:false`) reste distinct et inchangé.
- **Aucun envoi depuis un serveur de test** : l'envoi réel exige à la fois `NODE_ENV=production`
  et la base réelle `dig.sqlite`. Les copies de base (contrôles de déploiement, sessions de test)
  ne peuvent donc pas envoyer d'e-mail, même si une ligne est en attente.
- **Arrêt d'urgence** : `DIG_SEASON_MAIL=0` dans l'environnement du service (aucune mise en
  file, aucun envoi), ou `SEASON_MAIL_TRANSPORT=off` (mise en file sans envoi).

### 6. Fichiers

- `server/seasonMail.js` (nouveau) : file, construction des deux e-mails, transport, vue admin.
- `server/seasons.js` : un appel en fin de passage du planificateur, protégé (ne bloque jamais
  la rotation).
- `server/index.js` : initialisation des tables (ajout seul) et 3 routes admin
  (`GET /api/admin/season-mails`, `POST …/test`, `POST …/:id/retry`), journalisées
  (`admin_action`).
- `public/admin/index.html`, `public/admin/admin.js` : fiche « E-mails de saison ».
- `scripts/season-mail-test.js` (nouveau) : aperçu ou e-mail de TEST à partir d'une **copie** de
  la base (refuse `dig.sqlite`).
- `test/season-mail-94.test.js` (nouveau) : 4 tests.

### 7. SHA, branche et procédure de test

- Branche : `feature/94-emails-saison` (commit `d76a9f2`).
- `develop` : `109efaa` (merge de `d76a9f2`) ; ce rapport est intégré par un commit de documentation ultérieur, sans nouveau déploiement.
- Tests automatiques : `npm test`. Le fichier `test/season-mail-94.test.js` couvre :
  - l'absence de rattrapage à la mise en service ;
  - le fait que rien ne part avant la clôture ;
  - des saisons de **120+ joueurs**, de **0** et de **1** joueur (tous présents dans le texte, le
    HTML et le CSV) ;
  - les égalités et le départage ;
  - un exclu, un joueur Auto-Dig seul, un inactif, un compte créé après la saison ;
  - un snapshot qui reste juste même si les valeurs en direct sont modifiées après la clôture ;
  - les promotions de ligue ;
  - la limite d'un envoi par saison, y compris avec des passes concurrentes ;
  - l'échec, le réessai différé, l'abandon, le réessai manuel et la reprise d'une réservation
    orpheline ;
  - l'impossibilité d'envoyer hors production ou depuis une base de test ;
  - un fichier SMTP jamais exposé et l'échappement HTML.
- Aperçu manuel (sans envoi) :
  `sqlite3 server/data/dig.sqlite ".backup /tmp/copie.sqlite"` puis
  `node scripts/season-mail-test.js /tmp/copie.sqlite --html /tmp/apercu.html`.

### 8. Vérifications effectuées

- `npm test` : 1136/1136 sur la branche (après correction de 3 contrôles du panel : pas de
  `confirm()` natif, `innerHTML` statique, type de journal existant `admin_action`), sur `develop`
  `109efaa` et sur la release exacte.
- Simulation de la vraie clôture S49 → S50 sur une copie de la base de production (voir § 3) :
  un seul e-mail de fin, puis un seul de début, même après plusieurs passes.
- Serveur de test (port 3101, copie de la base, transport « fichier ») : routes admin, e-mail de
  TEST, limite de 5 min, fiche admin en 1280×900 et 390×844 (navigateur headless), sans erreur
  JavaScript.
- Copie de la base de production démarrée en `NODE_ENV=production` (port 3122) : `/health` ok,
  `/api/version` = `1.0.0+109efaa`. Empreintes `users`, `user_saves`, `season_rankings`,
  `seasons`, `leagues`, `player_click_tracking` identiques avant et après. Seules 2 tables ont
  été ajoutées. **Aucun envoi** : base de copie, transport inactif.
- **Envoi réel du TEST** (05/12 17:30 Bruxelles) avec `scripts/season-mail-test.js --send` sur une
  copie de la base de production, au destinataire administrateur existant (`l***@g***.com`,
  masqué) :
  - réponse SMTP : `250 2.0.0 Ok: queued as 28936a2e-…` ;
  - sujet : « [TEST - pas la clôture] [DIG!] Fin de saison — Saison 49-2026 « 🎁 La Saison de
    Saint-Nicolas » — classement intégral (3 joueurs classés) » ;
  - contenu : classement provisoire en direct + aperçu de l'e-mail de début.

  Ce test a été fait depuis une copie : il n'apparaît donc pas dans le journal du panel de
  production. Le bouton « Envoyer un e-mail de TEST » du panel le fait depuis la production.
- Non vérifié à ce jour : l'envoi automatique réel, qui n'aura lieu qu'à la clôture du 07/12. La
  réception effective dans la boîte (et non dans les indésirables) reste à confirmer par le
  propriétaire.
- Données des joueurs : aucune modification. Ajout de 2 tables (`season_mail_outbox`,
  `season_mail_meta`), sans aucune réécriture.

### 9. Déploiement

- Déploiement `0acfbdd → 109efaa` le 05/12/2026 à 17:28 (Bruxelles), via le `deploy.sh` de la
  release. Sauvegarde vérifiée : `~/backups/dig/dig-20261205-172855-pre-deploy-109efaa.sqlite`.
- Après déploiement :
  - `https://dig.lodygames.com` et `https://dig.lodylands.com` répondent 200, avec
    `/api/version` = `1.0.0+109efaa` ;
  - `quick_check` = ok ;
  - journal sans erreur, avec `[season-mail] mise en service … à partir de 2026-12-05 16:28:56
    UTC` ;
  - empreintes joueurs identiques à la sauvegarde pré-déploiement.
- Aucune génération IA n'était en cours (dernier appel de l'atelier : 04/12 12:04).
- Retour arrière :
  - `git -C /home/ubuntu/Dig reset --keep 0acfbdd`, puis `sudo systemctl restart dig` (aucune
    dépendance modifiée). Les tables ajoutées restent, inertes ;
  - arrêt des seuls e-mails : `DIG_SEASON_MAIL=0`.

### 10. Test fonctionnel à faire par le propriétaire

1. **Maintenant** : vérifier la réception de l'e-mail
   **« [TEST - pas la clôture] [DIG!] Fin de saison — Saison 49-2026 … »** (regarder aussi les
   indésirables). Merci de **confirmer seulement sa réception** dans le ticket : il ne demande
   aucune décision de règles.
2. **Lundi 07/12 vers 01:00–01:05 (Bruxelles)**, vérifier la réception de deux e-mails :
   - « Fin de saison — Saison 49-2026 … classement intégral » : tous les joueurs de S49 sont
     présents, avec un CSV joint ;
   - « Début de saison — Saison 50-2026 « Grottes et dés » — 7 images à générer ».
3. Facultatif : panel → Ligues & Saisons → Saison en cours → « E-mails de saison ». Les deux
   lignes doivent apparaître en « ✅ envoyé », avec le code SMTP `250`.

### 11. Choix techniques faits seul

- **Transport** : réutilisation du fichier SMTP administrateur existant plutôt que du SMTP
  « joueurs » du jeu. Ce dernier n'est pas configuré (`mail:false`, #43), alors que ce fichier
  envoie déjà avec succès au propriétaire. Aucun secret n'a été créé, lu par l'agent ni déplacé.
- **Déclenchement** : rattaché au planificateur des saisons (événement de clôture durable et
  snapshot), plutôt qu'à un cron horaire.
- **Mise en service sans rattrapage**, pour ne pas envoyer 48 e-mails au déploiement.
- **Comptes sans participation** : listés par pseudo, sans rang, avec la raison (« aucune
  activité », « Auto-Dig seulement »). Les comptes créés après la fin de la saison ne sont pas
  listés.
- **Pas d'e-mail de « début » pour S49**, déjà commencée : son contenu figure dans l'e-mail de TEST.

### 12. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Seule la confirmation de réception de l'e-mail de TEST est
demandée.

### 13. Reste à faire

- Vérification après l'événement (07/12 vers 01:05) : présence des deux lignes « envoyé » dans
  `season_mail_outbox`, complétude du classement par rapport au snapshot S49. C'est la prochaine
  action du superviseur après la clôture (« Bloquant MVP »).
- Après lancement (suggestions, non réalisées) : un e-mail d'alerte si la collection de la semaine
  suivante n'est pas prête à J-1 ; un lien vers le classement figé dans le panel.
