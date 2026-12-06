# Ticket #104 — Lier son compte Dig à Discord (OAuth2 identify) + 1 fragment unique de bienvenue

Lien : https://github.com/ReC82/Dig/issues/104 · Session DIGORCH du 06/12/2026

## 1. État réel

**Déployé en production (SHA `876fb71`), fermé tant que l'application Discord n'existe pas — en attente
d'UNE action du propriétaire (≈ 5 min, gratuite), puis de sa recette.**

Tout ce qui ne dépend pas d'un secret est livré et testé. Sans `DISCORD_LINKING_ENABLED=on` +
identifiant/secret Discord dans `/etc/dig/dig.env`, les joueurs voient dans Profil → « Comptes liés » :
« 🎮 Discord — Non lié · La liaison avec Discord arrive bientôt », **sans bouton** (pas de bouton cassé,
aucun fragment promis ni donné).

## 2. Résultat et changements

### Ce que voit le joueur (une fois Discord configuré)

Profil → section **🔗 Comptes liés** (au-dessus de « Inviter des amis ») :

- **Non lié** : « 🎮 Discord — Non lié », texte d'explication, « 🔮 +1 fragment une seule fois, à ta
  première liaison », « réservé aux comptes Discord créés depuis au moins 7 jours », mention « DIG! ne
  reçoit que ton identifiant et ton pseudo Discord : ni e-mail, ni serveurs, ni messages, ni contacts »,
  bouton **Lier mon compte Discord** (44 px).
- Clic → page officielle de consentement Discord → retour sur DIG! (adresse nettoyée), message
  « 🎮 Compte Discord lié ! » puis « +1 fragment de bienvenue : merci d'avoir lié Discord ! » ;
  le compteur FRAGS augmente de 1.
- **Lié** : « Discord lié : <nom affiché> », « Lié le … », « 🔮 +1 fragment de bienvenue reçu le … »,
  lien « Actualiser mon pseudo Discord » (repasse par Discord, met à jour le nom, jamais de fragment),
  repli « Retirer la liaison Discord » (mot de passe DIG! exigé). Le nom Discord apparaît aussi sous le
  pseudo dans l'en-tête du Profil (🎮).
- Messages clairs (FR/EN/NL/ES/IT) pour : annulation chez Discord (« rien n'a changé »), Discord déjà lié
  à un autre compte, autre Discord déjà lié, délai de 30 j / 7 j, demande expirée ou ouverte dans un autre
  navigateur, pause, erreur.

### Règles et sécurité (exigences du ticket)

| Exigence | Réalisation |
|---|---|
| OAuth2 vérifié, pas de comparaison de pseudo/e-mail | code d'autorisation + **PKCE S256** + `state` aléatoire 256 bits à usage unique, lié à la session ET au compte de départ ; `GET /users/@me` côté serveur |
| `identify` seulement, pas d'e-mail | scope `identify` (testé) ; aucun e-mail lu ni stocké, même si Discord en renvoyait un |
| Clé permanente | identifiant Discord (snowflake) `UNIQUE` ; le pseudo n'est qu'affiché, mis à jour par « Actualiser » |
| Aucun jeton conservé | jeton lu une fois puis **révoqué** (`/oauth2/token/revoke`) ; absent de la base et des sessions (testé) |
| Pas de social login, pas de compte créé/fusionné | départ uniquement par `POST /api/discord/link/start` d'un joueur déjà connecté ; rien d'autre qu'une ligne `discord_links` |
| 1 fragment à vie par compte ET par Discord | table `discord_link_rewards` (`UNIQUE user_id`, `UNIQUE discord_user_id`), décision dans la transaction de liaison ; versement par `POST /api/me/discord/collect` (transaction + révision de sauvegarde, rejeu/double clic = 0) |
| Discord déjà lié ailleurs | refus « taken », aucune liaison doublon |
| Retrait | mot de passe DIG! exigé ; fragment et historique conservés ; relier = aucun nouveau fragment ; un Discord retiré ne se relie pas à un AUTRE compte avant 30 j, un compte ne change pas de Discord avant 7 j |
| Parrainage séparé | aucune écriture dans `referrals` (testé) ; aucun fragment de parrainage lié à Discord |
| Anti-abus sans données supplémentaires | fragment réservé aux comptes Discord ≥ 7 jours (date lue dans l'identifiant, sans scope en plus) ; plafond global 50 fragments / 24 h ; dans ces cas la liaison se fait sans fragment et **le droit n'est pas consommé** |
| Kill switch + montant réglable | admin : pause immédiate, fragment ON/OFF, montant 0–10 (nouvelles liaisons seulement), âge minimal, plafond 24 h — journalisés |
| Mobile / PWA | navigation pleine page vers Discord puis retour sur l'origine (même cookie de session, SameSite=Lax) ; F5 et multi-onglets sans double crédit |

### Admin

Admin → **Bêta fermée → « 🎮 Liaison Discord »** : état de la configuration (sans secret) avec les
**adresses de retour exactes** à déclarer chez Discord, totaux (liés, fragments accordés/versés, sur 24 h,
refus 7 j), réglages, 100 dernières liaisons (joueur, nom Discord, **ID technique**, date de création du
compte Discord, fragment), 100 dernières tentatives (refus, annulations, erreurs, avec raison), journal
des réglages et versements, bouton **Retirer** en cas d'abus (fragment pas encore versé annulé ; un
fragment versé n'est jamais retiré).

### Fichiers

- `server/discordLink.js` (nouveau) — config, client OAuth2 Discord, règles, tables (ajout seul), routes joueur.
- `server/index.js` — branchement, `discord` dans `/api/me`, `POST /api/me/discord/collect`, routes admin, `init()`.
- `server/playerAdmin.js` — suppression d'un compte de test : historique + fragment Discord conservés (anti-abus).
- `public/js/main.js`, `public/css/style.css` — carte Profil, retour `?discord=`, versement.
- `public/js/i18n.js` (FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (IT) — 40 textes.
- `public/admin/index.html`, `public/admin/admin.js` — carte admin.
- `docs/OPERATIONS.md` — procédure de mise en service.
- Tests : `test/discord-link-104.test.js`, `test/e2e/discord-link-104.e2e.js`.

## 3. SHA, branche, procédure de test

- Branche `feature/104-liaison-discord` (commit `9b452d9`), **develop `876fb71`**.
- `npm test` (inclut `test/discord-link-104.test.js` : faux Discord local, aucun appel extérieur).
- Parcours navigateur : voir l'en-tête de `test/e2e/discord-link-104.e2e.js` (serveur de test + faux Discord).

## 4. Vérifications effectuées

- `npm test` complet sur la branche : **1216/1216** ; sur la release `876fb71` : premier passage 1215/1216 (`fragment-pack-85` bloqué 120 s sur son serveur HTTP de test, sans lien avec #104 ; 8/8 seul en 1,2 s), puis **nouvelle suite complète 1216/1216** avant tout déploiement.
- `discord-link-104` (8 tests) : fermé par défaut (404, « bientôt », tables vides) ; configuration
  (secret requis, faux serveur refusé en production, origines https) ; PKCE/state/scope `identify` ;
  jeton révoqué et absent base + sessions ; ID non exposé au joueur ; e-mail Discord ignoré ; versement
  unique même en double clic simultané (seul `relicFragments` change, +1) ; rejeu du retour → expiré ;
  « Actualiser » sans fragment ; autre Discord refusé ; même Discord sur un autre compte refusé ;
  annulation ; **pseudo Discord identique à un pseudo DIG! sans effet** ; state falsifié ; retour dans une
  autre session ; retrait avec mot de passe ; délai 30 j / 7 j ; pause admin ; réglages bornés ; retrait
  admin annulant un fragment non versé ; règles unitaires (compte trop récent, récompense coupée, plafond
  24 h, montant modifié pour les nouvelles liaisons seulement, unicité en base).
- Chromium réel PC 1280×900 + smartphone 390×844 : **28/28** (carte, annulation, liaison, +1 fragment dans
  la sauvegarde, rechargement, actualisation sans second fragment, pas de débordement, aucune erreur
  console). Carte admin vérifiée dans le navigateur (aucune erreur).
- **Non vérifié** : le vrai Discord (application inexistante) — à faire après la mise en service, voir §6.

**Impact sur les données des joueurs** : aucune modification ; 6 tables ajoutées (`discord_links`,
`discord_link_history`, `discord_link_rewards`, `discord_link_attempts`, `discord_link_settings`,
`discord_link_audit`), vides tant que la liaison est fermée.

## 5. Déploiement

- **Déployé : `876fb71`** le 06/12/2026 à 01:27 (Bruxelles), précédent `4cd0243` ; `main` avancé en avance rapide.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261206-012744-pre-deploy-876fb71.sqlite`.
- Avant : copie de la base de production démarrée en `NODE_ENV=production` (port 3122) → `/health` et
  `/api/version` OK, 6 tables `discord_*` ajoutées avec les réglages par défaut, empreintes (lignes + hachage)
  de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ;
  copie supprimée.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+876fb71` ;
  `POST /api/discord/link/start` → 404 (fermé, attendu sans configuration) ; `journalctl -u dig` sans
  erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à celles d'avant le déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4cd0243` + `sudo systemctl restart dig` (aucun
  changement de dépendances) ; les tables ajoutées restent sans effet. Plus simple : la liaison est fermée
  par défaut, et la pause admin la referme à tout moment.

## 6. Action du propriétaire (une seule) puis test fonctionnel

**Action (≈ 5 min, gratuite)** — détail dans `docs/OPERATIONS.md` § « Compte Discord lié » :

1. https://discord.com/developers/applications → **New Application** « DIG! » → **OAuth2** →
   **Redirects** : ajouter `https://dig.lodygames.com/api/discord/callback` et
   `https://dig.lodylands.com/api/discord/callback` → **Save** ; copier le **Client ID** ;
   **Reset Secret** → copier le **Client Secret**. (Pas de bot, « Public Client » désactivé.)
2. Sur le serveur (le secret n'est jamais affiché) :

   ```
   sudo cp -p /etc/dig/dig.env /etc/dig/dig.env.avant-discord-$(date +%Y%m%d-%H%M%S)
   read -rp 'Client ID Discord : ' ID; read -rsp 'Client Secret Discord : ' S; echo
   printf 'DISCORD_LINKING_ENABLED=on\nDISCORD_CLIENT_ID=%s\nDISCORD_CLIENT_SECRET=%s\nDISCORD_LINK_USERS=<ton pseudo DIG!>\n' "$ID" "$S" | sudo tee -a /etc/dig/dig.env >/dev/null
   unset ID S; sudo systemctl restart dig
   ```

   (`DISCORD_LINK_USERS` = essai réservé à ton compte ; retirer la ligne + redémarrer pour ouvrir à tous.)

**Test en jeu (≈ 3 min, téléphone puis PC)** :

1. Admin → Bêta fermée → « 🎮 Liaison Discord » : « 🟢 Liaison ouverte » + les 2 adresses de retour.
2. Jeu, connecté → 👤 Profil → « Comptes liés » : « Discord — Non lié », « +1 fragment une seule fois »,
   bouton « Lier mon compte Discord ».
3. Clic → page Discord « DIG! veut accéder à ton compte » : seule la permission **« Accéder à ton nom
   d'utilisateur, ton avatar et ta bannière »** (pas d'e-mail) → **Annuler** : retour sur DIG!, « Liaison
   Discord annulée : rien n'a changé ».
4. Recommencer → **Autoriser** : retour sur DIG!, « Compte Discord lié ! » puis « +1 fragment de bienvenue »,
   FRAGS +1, carte « Discord lié : <ton nom> », « +1 fragment de bienvenue reçu le … ».
5. F5, puis « Actualiser mon pseudo Discord » → « Pseudo Discord mis à jour », FRAGS inchangé.
6. (Facultatif) Retirer la liaison (mot de passe) puis relier : lié de nouveau, **aucun** nouveau fragment.
7. Admin : la liaison apparaît avec l'ID technique et « +1 versé ».

Après ces 10 min de service confirmé, l'annonce joueur se publie depuis le panel (📰 Actualités → Type
nouveauté), proposée : « 🎮 Lie Discord à ton compte DIG! — Profil → Comptes liés : lie ton compte Discord
en passant par la page officielle de Discord et reçois 1 fragment, une seule fois (compte Discord d'au
moins 7 jours). DIG! ne voit ni ton e-mail ni tes messages. » (aucune annonce avant l'activation réelle).

**Classement : Bloquant MVP public — non** (« Après lancement », P0 bêta demandé par le propriétaire :
livré et activable en 5 min sans nouveau déploiement).

## 7. Choix techniques faits seul

- **OAuth2 Discord direct, sans Auth0** : plus simple (aucun tenant, aucun abonnement), même modèle que la
  liaison X (#51) déjà relue ; Google/`SOCIAL_LOGIN` inchangé. `user_identities` n'est pas réutilisée :
  elle porte des identités de **connexion** (Google) et un e-mail ; une table dédiée garde la liaison
  Discord séparée de toute connexion, avec son historique et ses règles anti-abus.
- **Départ en POST** (pas un lien GET) : un site tiers ne peut pas déclencher le parcours ; le `state` est
  aussi lié au compte connecté au départ (retour dans une autre session = rien n'est lié).
- **Versement différé et idempotent** (comme le parrainage #99) : le serveur ne réécrit jamais une
  sauvegarde pendant que le joueur joue ; le jeu envoie d'abord son état, puis le serveur ajoute le fragment
  dans une transaction avec la révision.
- **Anti-comptes jetables sans données en plus** : âge du compte Discord lu dans son identifiant (7 j par
  défaut), plafond global 50 / 24 h, délais 30 j / 7 j comme X. Ces garde-fous ne consomment pas le droit
  au fragment (un vrai joueur au compte Discord récent peut le recevoir plus tard en reliant).
- **Retrait = mot de passe DIG!** ; aucun jeton à révoquer côté Discord puisqu'aucun n'est conservé
  (révoqué dès la lecture du profil). Pas d'e-mail de notification (Discord n'est pas une méthode de connexion).
- Pas de changelog joueur maintenant (fonction fermée = pas encore trouvable) : ligne
  `Changelog-joueur: aucun (…)` dans le commit ; annonce depuis le panel à l'activation (règle #102).

## 8. Décisions demandées au propriétaire

Aucune décision bloquante. Une seule **action** : créer l'application Discord et poser les 3 variables
(§6). Réglages proposés par défaut, modifiables dans l'admin sans déploiement : âge minimal du compte
Discord **7 jours**, plafond **50 fragments / 24 h** — à ajuster après observation si tu le souhaites.

## 9. Restant à réaliser

- Mise en service par le propriétaire, puis test réel bout-en-bout avec Discord (§6) et annonce panel.
- (Suggestion, hors périmètre) X/Twitter et autres plateformes plus tard sur le même modèle.
