# Ticket #95 — Invité → inscription : conserver réellement la progression + grande fenêtre de rappel

Lien : https://github.com/ReC82/Dig/issues/95 · Rapport du 05/12/2026 (session DIGORCH)

## 1. État réel

**Déployé en production (SHA `c12e6a1`) — en attente de recette du propriétaire.**
Classement : **Bloquant MVP public** (bêta : un invité ne doit plus croire sa partie perdue).

## 2. Cause racine (diagnostic)

Audit du code réellement déployé (`109efaa`) et reproductions navigateur (Chromium, PC 1280×900 et
smartphone 390×844), sur base neuve PUIS sur une **copie de la base de production** (réglages réels :
inscription sur invitation, anti-bot appliqué, pioche à charges) :

- **Dans le même navigateur et le même domaine, l'inscription classique gardait déjà la partie** :
  après inscription la page n'avait aucune sauvegarde serveur et poussait la sauvegarde locale de
  l'invité (reproduit 4 fois : pièces, profondeur, blocs identiques après inscription et après F5).
  Il n'y a donc pas d'effacement explicite dans ce cas précis.
- **Mais la partie d'un invité n'existe QUE dans le stockage local d'un navigateur sur un domaine** :
  rien n'en garde trace côté serveur. Elle est « perdue » dès que l'inscription se fait ailleurs :
  autre navigateur (lien ouvert dans le navigateur intégré de Teams/Gmail/WhatsApp puis inscription
  dans Chrome, ou l'inverse), application installée sur iPhone (stockage séparé de Safari),
  navigation privée fermée, autre appareil, ou **l'autre adresse du jeu** (`dig.lodylands.com` et
  `dig.lodygames.com` ont des stockages distincts, sans redirection — décision #45). C'est l'explication
  la plus probable de l'incident, sans examen des données du collègue (exclu par le propriétaire le 05/12).
- **Défauts réels du code, corrigés ici :**
  1. le transfert était **implicite et non vérifié** : la partie invitée partait dans la première
     sauvegarde ordinaire, sans contrôle, sans journal, sans copie de secours, sans confirmation ;
     ses blocs manuels comptaient **rétroactivement** au classement de la saison ;
  2. **connexion d'un invité à un compte déjà joué : la partie invitée était écrasée en silence**
     (sauvegarde locale remplacée par celle du compte, sans copie ni message) ;
  3. l'avertissement se limitait à un petit message furtif au 1er bloc (« Connectez-vous pour
     sauvegarder votre progression ! »), invisible en pratique.

## 3. Changements réalisés (comportement visible)

**Serveur** — `server/guestTransfer.js`, route `POST /api/me/guest-transfer` (`server/index.js`) :
- transfert **une seule fois**, **seulement si le compte n'a encore aucune partie** (sinon 409
  `account_has_save` : jamais d'écrasement) ; contrôle de la session de jeu (#35) ;
- contrôles de cohérence (types, valeurs ≥ 0 et bornées, profondeur ≤ blocs cassés + 1) → refus
  explicite 400 `guest_save_invalid`, journalisé (`guest_save_rejected`), rien d'écrit, nouvel essai possible ;
- **aucun point classé rétroactif** : blocs manuels/auto, clics, indices anti-bot remis à zéro à la
  création du compte ; la profondeur classée se reconstruit par la validation serveur habituelle
  (#9/#25/#77). Collection : objets « serveur seul » falsifiés retirés (#39), comme pour toute sauvegarde ;
- écriture + journal `user_events` (`guest_save_transferred` : transferId, version, résumé chiffré,
  aucune donnée personnelle) dans **une transaction** ; **rejeu idempotent** par `transferId`
  (double envoi, réponse perdue, F5 pendant l'envoi) ;
- réglages admin **Config → 👤 Joueurs invités** : `guest_reminder_blocks` (défaut 20, 0 = jamais),
  `guest_reminder_every` (défaut 60) ; transmis au jeu par `/api/seasons/current` (`config.guestReminder`).
  Réglages ajoutés par `INSERT … ON CONFLICT DO NOTHING` (aucune donnée existante modifiée).

**Jeu** — `public/js/guestProgress.js` (nouveau), `public/js/main.js`, `index.html`, `style.css` :
- **grande fenêtre** (presque plein écran, responsive, focus clavier, Échap) après 20 blocs cassés
  sans compte : « **Sauvegardez votre progression !** », « En créant un compte, retrouvez votre partie
  et continuez sur vos appareils. », cartes en grands chiffres lues dans la partie **déjà sauvegardée**
  (pièces, profondeur, niveau de pioche, blocs cassés, gemmes et fragments s'il y en a), note honnête
  (« cette partie n'existe que dans ce navigateur ; le classement de la saison démarre à la création du
  compte ») ; bouton **« Je m'inscris et je garde ma progression »** → **formulaire d'inscription
  habituel** (Paramètres → Compte, champ pseudo prêt) ; **« Continuer sans compte »** discret → rappel
  seulement 60 blocs plus tard. Jamais pendant le parcours guidé du tutoriel, un coffre, le défi
  anti-bot ou une autre fenêtre, ni hors de l'écran de minage (reporté au bloc suivant). Fenêtre
  exposée `DigGuest.isOpen()` pour la future invite d'installation (#96 : pas de fenêtres simultanées) ;
- **copie de secours** de la partie invitée (`dig_guest_backup_v1`) prise **avant** l'inscription ou
  la connexion, effacée **seulement** après confirmation du serveur ;
- inscription réussie → transfert → fenêtre « **Compte créé — progression sauvegardée** » avec les
  chiffres renvoyés par le serveur, **uniquement après sa réponse** ; échec réseau → message « rien
  n'est perdu », aucune sauvegarde ordinaire envoyée (pas de contournement), nouvel essai automatique
  (30 s ou F5, même transferId) ; partie refusée → explication, copie gardée sur l'appareil ;
- connexion d'un invité à un **compte déjà joué** → partie du compte reprise, partie invitée **jamais
  mélangée ni effacée** : fenêtre « Partie de votre compte reprise », copie gardée, **rendue à la
  déconnexion** (« Votre partie invitée est reprise sur cet appareil ») ; compte existant **sans**
  partie → transfert comme à l'inscription ;
- formulaires : note sous le titre quand une partie invitée existe (« Votre partie actuelle (X pièces,
  Y m) sera rattachée à ce nouveau compte » / à la connexion : transférée seulement si le compte n'a
  aucune partie) ;
- textes fr, en, nl, es et it (italien complet, `i18n/it.json` + `locales/it.js` régénéré).

## 4. SHA, branche et procédure de test

- Branche `fix/95-invite-inscription-progression` (commit `44f718a`), fusion dans `develop` : **`c12e6a1`**.
- Tests automatisés : `npm test` (nouveau `test/guest-transfer-95.test.js`, 10 tests : transfert
  fidèle sans point classé, journal, rejeu concurrent idempotent, compte joué jamais écrasé, 6 parties
  incohérentes refusées puis nouvel essai valable, 401 / autre appareil, réglages admin bornés,
  fenêtre au seuil puis espacée et bloquée quand le jeu ne le permet pas, copie au transferId stable,
  ordre des opérations dans main.js).
- Essai navigateur : `test/e2e/guest-transfer-95.e2e.js` (mode d'emploi en tête du fichier).

## 5. Vérifications effectuées

- `npm test` complet : **1146/1146** sur la branche (après correction d'une règle CSS signalée par
  `shop-guide`), sur `develop` `c12e6a1`, et sur la release (voir § 6).
- Essai navigateur **sur une copie de la base de production** (réglages réels, inscription sur
  invitation), PC 1280×900 et smartphone 390×844, aucune erreur JavaScript :
  - fenêtre au seuil (abaissé à 5 pour l'essai) avec les vraies valeurs (ex. 604 pièces, 7 m, Nv.1,
    6 blocs), dans l'écran, bouton principal ≥ 48 px, focus dessus ;
  - « Continuer sans compte » → partie continue, rappel 10 blocs plus tard (espacement de l'essai) ;
  - erreur de validation (mot de passe trop court) → partie intacte ; inscription → « Compte créé —
    progression sauvegardée », ex. **956 pièces, 17 m, 16 blocs conservés**, copie effacée ;
  - F5 puis connexion sur un autre navigateur (autre appareil) → mêmes acquis (ex. 1006 pièces, 19 m,
    18 blocs) ; classement de la saison = **2 blocs** (minés après l'inscription), pas les 16 d'avant ;
  - invité (4 blocs) qui se connecte à un compte joué (18 blocs) → compte repris, invitée gardée puis
    rendue à la déconnexion.
  - Note : un premier passage du script cliquait toujours au même pixel ; l'anti-bot de production
    (#91, appliqué) a ouvert sa vérification — comportement attendu, script corrigé (clics variés).
- Copie de la base supprimée après l'essai ; serveur de test arrêté.
- **Non vérifié** : appareil Android/iPhone réel et application installée (essai en émulation
  mobile Chromium) ; navigateur intégré d'une messagerie.

**Impact sur les données des joueurs** : aucun compte, progression, monnaie ni classement existant
modifié. Ajouts seulement : 2 réglages, lignes `user_events` lors d'un transfert. La route n'agit que
sur un compte connecté **sans** sauvegarde.

## 6. Déploiement

- **SHA déployé : `c12e6a1`** (05/12/2026 18:34 Bruxelles), précédent `109efaa`.
- Release : `npm test` complet **1146/1146** sur le SHA exact.
- Copie de la base de production démarrée en `NODE_ENV=production` : `/health` et `/api/version`
  OK ; empreintes (nombre de lignes + hachage de toutes les colonnes) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; seuls
  ajouts : réglages `guest_reminder_blocks=20`, `guest_reminder_every=60`. Copie supprimée.
- Aucune génération IA en cours avant le redémarrage.
- `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261205-183449-pre-deploy-c12e6a1.sqlite`, santé et version OK.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, version
  `1.0.0+c12e6a1` ; journal sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à
  la sauvegarde pré-déploiement ; `/api/seasons/current` → `guestReminder {20, 60}` ; route de transfert
  → 401 sans session ; aperçu navigateur de la fenêtre en production (PC et 390 px), aucune erreur
  JavaScript (aucun compte créé en production).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 109efaa` puis `sudo systemctl restart dig`
  (pas de changement de dépendances ; aucune migration à annuler, les 2 réglages ajoutés sont inertes).

## 7. Choix techniques faits seul

- **Compteurs classés remis à zéro au transfert** (exigence du ticket : pas de point classé
  rétroactif) ; pièces, gemmes, fragments, améliorations, profondeur de jeu repris tels quels — ce
  sont des données du navigateur, comme toute sauvegarde de ce jeu (le transfert ne crée aucun gain
  et n'ouvre pas de faille supplémentaire par rapport à une sauvegarde ordinaire).
- **Pas de fusion** d'une partie invitée dans un compte déjà joué (impossible sans risque de doublon
  ou d'écrasement) : la partie invitée reste sur l'appareil et revient à la déconnexion.
- **Seuil compté en blocs cassés** (tous blocs, toutes saisons), premier rappel 20 puis tous les 60 ;
  0 = désactivé. La fenêtre ne bloque jamais le jeu anonyme.
- Pas de sauvegarde serveur des invités anonymes (changement d'architecture et de vie privée) — voir § 8.

## 8. Décisions demandées au propriétaire

1. **Sauvegarde serveur des invités ?** La perte « autre navigateur / autre domaine / iPhone installé »
   ne peut disparaître totalement qu'avec une sauvegarde anonyme côté serveur (jeton dans le
   navigateur) ou en redirigeant `dig.lodylands.com` vers `dig.lodygames.com`. Options : (a) rien de
   plus, la grande fenêtre pousse l'inscription tôt — **recommandé pour le MVP** ; (b) redirection de
   domaine (revient sur la décision #45) ; (c) sauvegarde anonyme serveur (Après lancement).

Aucune autre décision nécessaire pour la recette.

## 9. Reste à faire

- Recette propriétaire (ci-dessous) ; essai sur un vrai téléphone.
- #96 (invite d'installation) : vérifier `DigGuest.isOpen()` pour ne pas ouvrir deux fenêtres.
- Amélioration possible (Après lancement) : si le défi anti-bot apparaît au même moment que la
  confirmation « progression sauvegardée », les deux fenêtres se superposent (le défi passe devant).

## Recette propriétaire (2 minutes)

1. Ouvrir https://dig.lodygames.com en **navigation privée** (invité neuf), choisir Français, passer le tutoriel.
2. Casser **20 blocs** : la grande fenêtre « Sauvegardez votre progression ! » s'ouvre ; noter les
   chiffres (pièces, profondeur, pioche, blocs) — ils doivent être ceux du haut de l'écran.
3. « Continuer sans compte » : la fenêtre se ferme, le jeu continue (prochain rappel ~60 blocs plus tard).
4. Revenir via Paramètres → Compte → S'inscrire (ou attendre le rappel et toucher « Je m'inscris et je
   garde ma progression ») : la note « Votre partie actuelle (… pièces, … m) sera rattachée… » s'affiche.
   Créer un compte de test (code d'invitation si demandé).
5. Attendu : fenêtre « **Compte créé — progression sauvegardée** » avec les mêmes chiffres ; F5 → mêmes
   valeurs ; connexion à ce compte sur un autre appareil → mêmes valeurs ; onglet Saison : seuls les
   blocs cassés **après** l'inscription comptent.
6. (Facultatif) Admin → Config → « 👤 Joueurs invités » : seuil et espacement réglables (0 = jamais).
