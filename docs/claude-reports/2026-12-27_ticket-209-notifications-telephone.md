# Ticket #209 — Notifications du téléphone, choisies par activité, et résumé hebdomadaire

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `1cd7b01` · en attente de recette du propriétaire sur un vrai téléphone

- Ticket : [#209](https://github.com/ReC82/Dig/issues/209) — [P2][PWA Notifications] · classement : **Après lancement**
- Déjà livré : cloche, jauges et avis dans le jeu (#191), application installable (#21) → Cette session : notifications même jeu fermé, éteintes par défaut.

## 1. Résultat

**Profil → Paramètres → 📳 Notifications du téléphone**

- **Tout est éteint au départ.** « Activer sur cet appareil » est le seul endroit où le navigateur demande l'autorisation. Après un refus, le jeu ne redemande plus : il explique où la rétablir.
- **Six choix, aucun coché d'office** : incubation arrêtée, œuf prêt à éclore, travaux terminés (avec une sous-option lingots et clés), expédition rentrée ou culture mûre, nouveautés de la semaine.
- **Aussi** : interrupteur général, heures calmes (22 h → 8 h, réglables), liste des appareils avec « Retirer », bouton « Envoyer un essai ».
- **iPhone** : l'écran demande d'abord d'ajouter DIG! à l'écran d'accueil, exigence d'Apple.

**Ce qui est envoyé**

- Un événement est annoncé une seule fois, et revérifié juste avant l'envoi : un œuf rechargé ou un lot déjà récupéré ne part pas. Rien de ce qui précède l'activation n'est annoncé.
- Les événements proches sont réunis. Au plus un envoi toutes les 5 minutes et 12 par jour.
- **Résumé** : dimanche 18 h (Bruxelles), trois titres au plus, seulement les nouveautés publiées dans la semaine. Aucun envoi s'il n'y en a pas. Premier envoi possible : dimanche 3 janvier 2027.
- Toucher la notification ouvre le bon écran. Aucun pseudo ni butin sur l'écran verrouillé.
- Déconnexion, changement de compte ou de mot de passe, suppression du compte : l'appareil ne reçoit plus rien.

La cloche, les jauges et les règles du jeu ne changent pas. Aucun e-mail.

![Écran à 320 px (éteint), 390 px (activé), 320 px (bas de l'écran) et 390 px (refus)](img/ticket-209/notifications-320-390.png)

Fichiers principaux : `server/push.js`, `server/pushTransport.js`, `server/pushText.js`, `server/pushRoutes.js`, `public/js/push.js`, `public/sw.js`.

## 2. Test à faire par le propriétaire (5 min, téléphone)

1. Ouvrir DIG! sur le téléphone (iPhone : depuis l'icône de l'écran d'accueil), puis Profil → Paramètres → **Notifications du téléphone**.
2. **Activer sur cet appareil** → autoriser → cocher « Travaux terminés » et « Expédition rentrée, culture mûre ».
3. **Envoyer un essai**, puis verrouiller le téléphone : la notification « Notifications activées » arrive.
4. Entre 8 h et 22 h, lancer une expédition de 30 min et fermer le jeu : une notification arrive au retour (jusqu'à une minute après). La toucher ouvre les Diglings.
5. Pour arrêter : décocher, ou « Retirer » l'appareil.

## 3. Vérifications

- **Tests locaux** : profil CRITIQUE, 315/315 fichiers, **2427/2427 verts** en 15 min 27 s (arbre `782e30bb72ce`), preuve réutilisée pour `develop` et la release. Un premier passage avait 2 échecs, tous deux causés par ce ticket et corrigés : le point « nouveau » ne s'affichait pas dans Profil, et un test écrivait un chemin `/tmp` en dur.
- **Nouveaux tests** : 31 (chiffrement conforme à l'exemple officiel de la norme, adresses internes refusées, doublons, redémarrage, comptes séparés, résumé, changements d'heure…).
- **GitHub Actions** : branche `7d0ec24` success, suite complète (https://github.com/ReC82/Dig/actions/runs/52180958452) ; `develop` `1cd7b01` success (https://github.com/ReC82/Dig/actions/runs/52182784811) ; `main` : success (https://github.com/ReC82/Dig/actions/runs/52183112961).
- **Navigateur (Chromium)** : 38 contrôles verts à 320, 390 et PC, en FR, EN, NL, ES et IT : activation, refus, iPhone, Retour, Échap, lien, déconnexion, admin. L'abonnement du navigateur y était simulé.
- **Services de notification** : une sonde sans destinataire a été reçue par Google, Mozilla et Apple, qui ont répondu « abonnement inexistant ». Le chemin d'envoi passe donc.
- **Copie de la base de production** : démarrage correct, `quick_check` ok, données joueurs identiques, aucun envoi. Copie supprimée.
- **Non vérifié** : réception réelle d'une notification, sur Android comme sur iPhone ; affichage par le système (le navigateur de test ne sait pas afficher de notification) ; ouverture depuis l'écran verrouillé.

## 4. Sécurité et confidentialité

- Seuls les services officiels de Google, Mozilla, Microsoft et Apple sont acceptés, en HTTPS. Les adresses internes sont refusées au moment de la connexion.
- Écritures réservées aux pages du jeu, compte connecté obligatoire, débit limité.
- Clé privée créée sur le serveur (lisible par le service seulement), jamais affichée, journalisée ni versionnée. **Elle n'est pas dans la sauvegarde de la base** : la perdre obligerait les joueurs à réactiver leurs appareils.
- L'administration ne montre que des volumes, sans joueur ni adresse. La page de confidentialité est à jour.
- **Deux domaines** : un appareil activé sur les deux adresses du jeu recevrait tout en double, car le navigateur ne permet pas de les relier. La liste affiche alors l'adresse de chaque appareil et conseille d'en garder une seule.

## 5. Réglages et arrêt d'urgence

Admin → 📰 Actualités → **📱 Notifications du téléphone** : interrupteur général, interrupteur par catégorie, jour et heure du résumé, délai entre envois, maximum par jour, volumes sur 14 jours. L'arrêt est immédiat et rien n'est rattrapé à la reprise. Détails : `docs/OPERATIONS.md`.

## 6. Recette UX

- U1–U16 : tenus. Tous les choix sont visibles sans défiler à 390 px ; à 320 px, il faut faire défiler. Cibles d'au moins 44 px.
- U13 : pictogramme utilitaire 📳 dans la ligne, icône de notification dessinée pour Android ; aucun nouvel élément de jeu. U14 : sans objet.
- **Point « nouveau »** : Profil → Paramètres → Notifications, à partir de 100 blocs, disparaît à l'ouverture.
- **Changelog joueur** : `2026-12-27-notifications-telephone` (✨, majeure, joueurs inscrits), publiée à 23:54. **Onglet Bientôt** : aucune annonce n'existait et la fonction est active, donc rien à ajouter.
- **Drapeaux** : aucun changé (36 lignes, 0 restreinte).

## 7. API IA

Aucun appel IA. L'italien a été traduit dans la session.

## 8. Déploiement

- `3c70a96` → **`1cd7b01`** le 27/12 à 23:44 par `scripts/deploy.sh`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-234427-pre-deploy-1cd7b01.sqlite`.
- Après : 200 et `1.0.0+1cd7b01` sur les deux domaines, « notifications du téléphone : actives » au journal, aucune erreur, `quick_check` ok, données joueurs identiques à la sauvegarde.
- **Retour arrière** : couper l'interrupteur admin suffit. Sinon revenir à `3c70a96` ; les nouvelles tables sont ignorées.

## 9. Choix techniques (réversibles)

- Aucune dépendance ajoutée : le chiffrement utilise les fonctions de Node.
- Si le serveur redémarre pendant un envoi, la notification est perdue plutôt qu'envoyée deux fois.
- Soin en retard qui ralentit l'œuf sans l'arrêter : pas de notification, car l'incubation continue.
- Puits et construction immédiate : pas de notification.
- Heures calmes activées par défaut ; ce qui arrive la nuit attend 8 h.

## 10. Décisions demandées

Aucune décision utilisateur nécessaire.

## 11. Reste à réaliser

La recette sur téléphone réel (section 2).

## 12. Nettoyage (#138)

**Nettoyage fin de ticket #209** : 2 élément(s) supprimé(s) (292.9 Mo) · libre 21.49 Go → 21.78 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-209-o1MEHS (4.1 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-1cd7b01 (288.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-209 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree du ticket : supprimé après intégration de ce rapport
