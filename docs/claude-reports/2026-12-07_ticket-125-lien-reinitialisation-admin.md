# Ticket #125 — Récupération manuelle de compte : lien personnel généré par l'admin et diagnostic de la déconnexion

- Ticket : [#125 — [P0] Récupération manuelle de compte — lien personnel généré par admin et diagnostic déconnexion](https://github.com/ReC82/Dig/issues/125)
- Session DIGORCH du 07/12/2026 (17:20 → 18:05, Bruxelles)

## 1. État réel

**Déployé en production (SHA `1c2ac39`) — en attente de recette.**
Version servie sur https://dig.lodygames.com et https://dig.lodylands.com : `1.0.0+1c2ac39`.

## 2. Diagnostic de la déconnexion du 07/12 à 16:55 (lecture seule)

Aucune écriture dans la base de production ; seules des lectures (`sqlite3 -readonly`, fichiers de session, journaux nginx et systemd).

**Le compte n'a rien perdu côté serveur.**

- Compte du propriétaire (ID 1) intact : dernière sauvegarde serveur le 07/12 à 17:14 (révision 21 492), 151 m, 13 gemmes. Les pièces du serveur sont bien plus élevées que les 44 145,99 de l'écran invité.
- L'écran invité affichait donc une **partie locale de l'appareil** (copie invitée ou partie d'un autre domaine), pas le compte.
- Aucun changement de mot de passe : `auth_version` = 3, inchangé depuis le 30/10.
- Aucune suppression, aucune réinitialisation ni action admin sur ce compte aujourd'hui.
- Deux sessions du compte étaient encore actives à 17:00 et 17:15. Un autre appareil ou onglet est donc resté connecté après l'incident.
- **Les déploiements ne sont pas en cause.** Les redémarrages de 15:31, 16:23 et 17:09 conservent les sessions, qui sont stockées sur disque. Les autres joueurs ont continué à sauvegarder sans erreur 401.

**Défaut réel trouvé et corrigé : le cookie de session n'était jamais renouvelé.**

- Il n'était envoyé qu'à la connexion, avec une durée de 7 jours.
- Côté serveur, la session était prolongée à chaque requête, mais le navigateur, lui, supprimait le cookie **7 jours après la connexion, même chez un joueur qui jouait tous les jours**.
- À ce moment-là, le jeu s'affiche en invité avec la partie locale de l'appareil.
- Correction : le cookie est renvoyé à chaque réponse. La session dure maintenant 7 jours **sans activité**.

**Limites du diagnostic.**

- Je ne peux pas prouver que cet appareil précis s'était connecté le 30/11 vers 16:55 : les journaux nginx du jeu ne commencent que le 04/12.
- Deux autres causes possibles restent ouvertes :
  - **Deux domaines.** dig.lodygames.com et dig.lodylands.com ont chacun leur propre cookie et leur propre sauvegarde locale. Être connecté sur l'un ne connecte pas l'autre, qui peut contenir une ancienne partie invitée.
  - **Données du navigateur effacées** (cookies, navigation privée, nettoyage automatique).

**Se reconnecter ne fait rien perdre.**

- À la connexion d'un compte qui a déjà une sauvegarde, le serveur refuse d'écraser celle-ci avec la partie invitée (`409 account_has_save`, #95).
- Le jeu reprend alors la sauvegarde du compte, et la partie invitée reste en copie sur l'appareil.
- Aucune des deux sauvegardes n'est écrasée.

**Ce qui existait déjà, pour ne rien dupliquer.**

- Mot de passe temporaire admin (#57) : `POST /api/admin/players/:id/temp-password`, rubrique Bêta. L'admin voit et transmet un mot de passe.
- Mot de passe oublié par e-mail (#43) : il demande une adresse e-mail accessible.
- Il n'existait aucun lien personnel sans e-mail. Le nouvel outil complète ces deux mécanismes, qui restent inchangés.

## 3. Changements réalisés

### Admin > Joueurs > fiche du joueur : « 🔑 Mot de passe oublié — générer un lien personnel de réinitialisation »

- **Choix de la validité** : 15 min, **30 min (par défaut)**, 1 h, 2 h ou 24 h.
- **Confirmation obligatoire** par le pseudo exact.
- **Lien affiché une seule fois**, avec un bouton 📋 Copier et la date d'expiration (heure de Bruxelles).
- **Un seul lien valable à la fois** : l'état « lien en cours jusqu'au … » est visible et peut être annulé. Le dernier lien est indiqué comme utilisé, annulé ou expiré.
- Le jeton n'est jamais renvoyé par l'état ni par l'historique.
- **Routes admin** (authentification admin obligatoire, `Cache-Control: no-store`, journalisées dans l'audit admin #25) :
  - `GET /api/admin/players/:id/reset-link`
  - `POST /api/admin/players/:id/reset-link` avec `{ confirm, ttlMinutes }`
  - `POST /api/admin/players/:id/reset-link/revoke`

### Page publique `https://dig.lodygames.com/reinitialiser#…` (FR/EN/NL/ES, tutoiement, mobile et PC)

- Elle affiche le pseudo du compte visé (fourni par le serveur) et ne propose aucun autre compte.
- Elle demande le nouveau mot de passe et sa confirmation (6 à 200 caractères), avec une case « Afficher ».
- Elle précise que la progression ne change pas et que les sessions seront fermées.
- **Pas de connexion automatique** : le message final invite à ouvrir le jeu et à se connecter. La reprise de sauvegarde habituelle s'applique alors.
- Lien expiré, déjà utilisé ou remplacé : la page l'explique clairement et invite à demander un nouveau lien.

### Sécurité

- **Jeton** : 32 octets aléatoires. Seul son SHA-256 est stocké, dans la nouvelle table `admin_reset_links`, qui est un ajout sans modification de l'existant. Il est lié à l'ID du compte et ne sert qu'à la réinitialisation.
- **Jeton dans le fragment de l'URL (`#…`)** : le navigateur ne l'envoie jamais au serveur, ni dans les journaux nginx, ni dans un en-tête Referer, ni à un outil d'analyse. Le test vérifie qu'il est absent des journaux du serveur.
- La page efface le jeton de la barre d'adresse et de l'historique dès son chargement.
- **Page protégée** : `Cache-Control: no-store`, `Referrer-Policy: no-referrer` et `X-Robots-Tag: noindex`. Le service worker ne la met pas en cache.
- **Usage unique atomique** : une seule requête peut marquer le lien utilisé. Test : 6 envois simultanés donnent 1 succès et 5 refus.
- **Annulation du lien** :
  - un nouveau lien remplace le précédent ;
  - l'admin peut l'annuler ;
  - **tout autre changement de mot de passe l'annule aussi** : e-mail #43, Paramètres ou mot de passe temporaire #57 (via `db.setUserPassword`).
- **Effets de la réinitialisation** :
  - le mot de passe est enregistré en bcrypt ;
  - `auth_version` + 1, donc **toutes les sessions existantes du compte sont fermées** ;
  - l'ancien mot de passe est refusé ;
  - les liens e-mail en attente sont annulés.
- **Audit sans secret** dans `user_events` :
  - événements : `admin_reset_link_created`, `admin_reset_link_used`, `admin_reset_link_revoked` ;
  - contenu : identifiant du lien, durée, origine de l'action admin ;
  - jamais le jeton ni le mot de passe.
- En production, le lien est refusé si l'adresse publique n'est pas en HTTPS. Le lien utilise la même adresse canonique que les e-mails de compte (`PUBLIC_BASE_URL`, sinon https://dig.lodygames.com).

### Session

`server/index.js` : `rolling: true`. Le cookie est renouvelé à chaque réponse, ce qui donne 7 jours **sans activité** au lieu de 7 jours après la connexion.

### Changelog joueur

`server/content/changelog/2026-12-07-session-ne-expire-plus.json` :

- type `fix`, importance `major`, public `registered`, lien `profile` ;
- titre « Tu restes connecté quand tu joues » ;
- publication automatique 10 min après la mise en service.

L'outil admin n'est pas annoncé aux joueurs : c'est une fonction d'administration.

### Fichiers

- Nouveaux :
  - `server/adminResetLink.js`
  - `public/reinitialiser.html`
  - `public/js/resetLink.js`
  - `test/admin-reset-link-125.test.js`
  - l'entrée de changelog
- Modifiés :
  - `server/index.js` (routes, page, session)
  - `server/db.js` (`setUserPassword` annule aussi les liens admin)
  - `public/admin/index.html` et `public/admin/admin.js` (section de la fiche joueur)

## 4. SHA, branche, procédure de test

- Branche : `fix/125-lien-reinitialisation-admin`, commit `3d5bb03`.
- `develop` : `1c2ac39` (merge `--no-ff`), identique à `main`, déployé.
- Tests automatisés :

```
node --test test/admin-reset-link-125.test.js
HOME=$(mktemp -d) npm test
```

Couverture du test :

- durée bornée ;
- jeton haché, jamais stocké ni journalisé ;
- remplacement du lien précédent, expiration, rejeu, concurrence ;
- droits admin : sans clé → 401, joueur connecté non admin → 401 ;
- confirmation par le pseudo ;
- en-têtes de la page ;
- pas de connexion automatique ;
- session d'un autre appareil fermée, ancien mot de passe refusé, nouveau accepté ;
- **sauvegarde identique au caractère près**, même ID, même pseudo ;
- audit sans secret, révocation manuelle ;
- cookie renouvelé sur une requête ordinaire.

## 5. Vérifications

| Contrôle | Résultat |
|---|---|
| Tests locaux (branche, sans fichier de clé IA `HOME=$(mktemp -d)`) | **1417/1417** |
| Tests release `1c2ac39` (`npm ci` + `npm test`) | **1417/1417** |
| GitHub Actions `develop` 1c2ac39 | ✅ success — https://github.com/ReC82/Dig/actions/runs/47869524523 |
| GitHub Actions `main` 1c2ac39 | ✅ success — https://github.com/ReC82/Dig/actions/runs/47872356263 |
| Version servie (`/api/version`, deux domaines) | `1.0.0+1c2ac39` |
| Navigateur headless : page à 390×844 (FR) | Pseudo affiché, jeton effacé de l'URL, mots de passe différents → message, succès ; nouveau mot de passe accepté, ancien refusé ; aucune erreur console |
| Navigateur headless : page à 1280×900 (EN) | Rejeu du lien → message « no longer valid » |
| Copie de la base de production démarrée (port 3122) | `/health` 200, version OK, `/reinitialiser` 200, **empreintes identiques** (users, user_saves, season_rankings, seasons, leagues, player_click_tracking), seule la table `admin_reset_links` est ajoutée |

**Non vérifié** : le panel admin dans un vrai navigateur. Il est contrôlé par la syntaxe, la présence de tous les identifiants HTML utilisés et les tests de l'API.

**Impact sur les données des joueurs** : aucun. Il y a seulement une table ajoutée et vide, et le cookie est renouvelé.

## 6. Déploiement

- **SHA déployé : `1c2ac39`**, le 07/12 à 17:55 (Bruxelles), par `scripts/deploy.sh` de la release. Pas de `npm ci` : le lock est inchangé.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261207-175515-pre-deploy-1c2ac39.sqlite`.
- Contrôles après déploiement :
  - les deux domaines répondent 200 ;
  - `/reinitialiser` renvoie 200 avec `no-store`, `no-referrer` et `noindex` ;
  - `pragma quick_check` = ok ;
  - les nombres de lignes des 6 tables joueurs sont identiques ;
  - l'empreinte des comptes (id, pseudo, hash, auth_version) est identique ;
  - le journal ne contient pas d'erreur ;
  - aucune génération IA n'était en cours (dernier appel de l'atelier : 14:28).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 95c96a9` puis `sudo systemctl restart dig`. Aucun `npm ci` n'est nécessaire. La table ajoutée peut rester sans effet.

### Test fonctionnel à faire par le propriétaire (Bloquant MVP public : oui, récupération de compte)

1. **Récupérer ton propre compte.**
   - Ouvre le panel : Admin › Joueurs › `lody` › section « 🔑 Mot de passe oublié — générer un lien personnel… ».
   - Laisse « 30 min », clique sur « Générer un lien de réinitialisation… », tape `lody`, puis copie le lien.
   - ⚠️ Ne le colle pas sur GitHub : envoie-le-toi en privé (WhatsApp ou Discord).
2. Ouvre le lien sur le téléphone ou le PC concerné.
   - **Attendu** : la page affiche « lody » et l'adresse devient `…/reinitialiser`, sans le code.
   - Choisis un nouveau mot de passe, confirme-le, puis valide.
   - **Attendu** : « C'est fait ! … », sans connexion automatique.
3. Ouvre le jeu et connecte-toi avec `lody` et le nouveau mot de passe.
   - **Attendu** : ta vraie progression du serveur revient (151 m, tes pièces, tes collections et bonus).
   - La partie invitée de l'appareil reste en copie : rien n'est écrasé.
   - Tes autres appareils sont déconnectés et l'ancien mot de passe ne fonctionne plus.
4. Rouvre le même lien.
   - **Attendu** : « Ce lien n'est plus valable ».
   - Dans la fiche, l'état indique « Dernier lien : utilisé ».
5. *(Facultatif)* Génère un lien, puis clique sur « Annuler le lien en cours ». **Attendu** : le lien affiche « plus valable ».
6. **Session** : tu ne devrais plus être déconnecté 7 jours après une connexion tant que tu joues. Ce point ne peut se constater qu'avec le temps.

## 7. Choix techniques faits seul

- **Jeton dans le fragment `#`** plutôt que dans `?token=` : c'est la seule façon de garantir qu'il n'apparaît ni dans les journaux nginx, ni dans un Referer, ni dans un outil d'analyse.
- **Nouvelle table** plutôt que l'ajout d'un usage à `auth_tokens` : la contrainte `CHECK (purpose IN …)` de `auth_tokens` ne se modifie pas sans recréer la table, ce qui serait une migration destructive. De plus, le lien admin n'est pas lié à une adresse e-mail.
- **Pas de connexion automatique** (demandé par le ticket) : si ce navigateur avait une session sur le compte, elle est fermée aussi.
- **Validité de 30 min par défaut**, bornée entre 5 min et 24 h : la proposition du ticket.
- **Session renouvelée** (`rolling`) en gardant la durée existante de 7 jours, sans activité.
- **Mot de passe temporaire #57 conservé** : il n'est pas supprimé. Le lien personnel est recommandé à sa place, car l'admin ne voit plus aucun mot de passe.

## 8. Décisions demandées au propriétaire (aucune n'est bloquante)

1. **Durée de session sans activité.** Elle est actuellement de 7 jours, désormais comptés depuis la dernière activité. Options : garder 7 jours, ou passer à 30 jours.
   - **Recommandation : 30 jours** pour un jeu sur mobile, d'autant qu'un changement de mot de passe ferme toutes les sessions.
2. **Deux domaines.** dig.lodygames.com et dig.lodylands.com ont des sessions et des sauvegardes locales séparées, ce qui peut donner l'impression d'être déconnecté ou d'avoir une autre partie. Options : garder les deux, ou rediriger l'un vers l'autre (réglage nginx, à faire par toi ou sur autorisation écrite).
   - **Recommandation : rediriger dig.lodylands.com vers dig.lodygames.com.**
3. **Mot de passe temporaire #57** (rubrique Bêta). Options : le garder en secours, ou le retirer maintenant que le lien personnel existe.
   - **Recommandation : le garder pour l'instant.**

## 9. Reste à réaliser

- Recette du propriétaire, étapes ci-dessus. Classement : **Bloquant MVP public**.
- Selon les réponses aux questions 1 et 2 : durée de session, redirection de domaine. Classement : **Après lancement**.
