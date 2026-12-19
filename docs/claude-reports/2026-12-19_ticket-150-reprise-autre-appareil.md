# Ticket #150 — [P0][BUG] Reprise de session de minage sur un autre appareil — activation des runes bloquée

Lien : https://github.com/ReC82/Dig/issues/150

## 1. État réel

**Déployé en production (SHA `fc561bb`) — en attente de recette du propriétaire.**
Classement : **Bloquant MVP public** (un joueur qui change d'appareil ne doit jamais être bloqué).

## 2. Cause constatée (journaux du 19/12, sans donnée personnelle)

Entre 13:00 et 13:03 (heure de Bruxelles), la même page sur téléphone voyait ses **sauvegardes acceptées**
(200) et ses signaux de présence acceptés, mais **les 4 activations de rune refusées** (409 « Partie ouverte
sur un autre appareil »). Le téléphone avait donc bien la main : le refus ne venait pas d'un autre appareil.

- **Cause principale** : l'icône 🔮 (sélecteur de runes à côté du bloc, #144) activait la rune **sans
  l'identifiant de la page** (`controllerId`) tant que la Boutique → Runes n'avait pas été ouverte après le
  chargement (l'activateur signé n'était branché que par l'écran de la boutique). Le serveur traitait la
  requête comme venant d'un vieil onglet d'avant #35 et la refusait puisqu'une page active existait. Le
  message s'affichait dans le sélecteur, sans fenêtre de reprise.
- **Défaut aggravant (audit du mécanisme #35)** : une page **évincée** (ex. PC resté ouvert au travail) reprenait
  la main **toute seule** dès que le bail du téléphone expirait (téléphone en arrière-plan plus de 45 s). Le
  téléphone, revenu au premier plan, se voyait alors refuser ses écritures : reprises en boucle possibles.
- **Défaut d'affichage** : la fenêtre « Partie ouverte sur un autre appareil » (z-index 1100) pouvait être
  cachée sous la fenêtre d'accueil PvP ou Compagnies (1200/1250).

## 3. Changements réalisés

- `public/js/main.js`
  - `_apiFetch` **signe automatiquement** toute écriture de jeu contrôlée par le serveur (sauvegarde, transfert
    invité, missions, coffres, trophées, festif, PvP, Discord, parrainage, vente/achat de matériaux, runes,
    bombes, village) et, sur un refus `notController`, passe la page **en lecture seule** avec la fenêtre de
    reprise — quel que soit le module appelant.
  - `DigRunes.setDeps` reçoit l'acheteur et l'activateur signés **dès le chargement** (icône 🔮 comprise).
  - Fenêtre de pause : bouton **« Reprendre la partie sur cet appareil »** (raison « autre appareil »),
    texte « cette page est en pause et ne peut plus rien modifier… l'autre appareil passera en pause ».
    Le bouton recharge la page, qui reprend la main atomiquement et relit la sauvegarde serveur.
  - Contrôle immédiat au retour au premier plan (déjà `visibilitychange`, ajouté `pageshow` pour les pages
    restaurées du cache mobile) ; `_lockPlay` idempotent (pas de doublon dans l'historique).
- `server/playSession.js` + `server/db.js` : table **ajoutée** `play_displaced` (pages évincées par une prise
  de main explicite, purgée après 30 jours). Une page évincée : `canResume` toujours faux, `onlyIfFree` refusé
  (`displaced: true`), pas de prise implicite par une écriture même après une déconnexion ailleurs. Seule la
  prise explicite (bouton) la réactive. Une page jamais évincée (prise de main ratée au chargement) reprend
  toujours un bail expiré comme avant.
- `public/css/style.css` : fenêtre de pause au-dessus de toutes les autres (z-index 1300).
- `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` : textes FR/EN/NL/ES + pilote IT (rédigés
  dans la session, aucun appel d'IA externe).
- `server/playerAdmin.js` : libellé de la nouvelle table pour la suppression d'un compte de test (#90).
- Tests : `test/play-session-150.test.js` (8 tests) ; `test/play-session.test.js` adapté (la page évincée ne
  reprend plus seule ; une page jamais évincée oui).
- Changelog joueur : `server/content/changelog/2026-12-19-reprise-autre-appareil.json` (fix, major, registered).
  Annonce Bientôt : aucune (correction de bug, pas de fonctionnalité en chantier annoncée).

Inchangé : authentification (aucune déconnexion forcée), protections anti-triche, idempotence des runes et
bombes (clé de requête), règles économiques, drapeaux (aucun drapeau touché → audit bêta non requis).

## 4. SHA, branche, procédure de test

- Branche `fix/150-reprise-session-appareil` : commit `6476639`.
- `develop` : merge `fc561bb` (déployé).
- Tests : `node --test test/play-session-150.test.js test/play-session.test.js`, puis `npm test`.

## 5. Vérifications

- Tests locaux : `npm test` complet **1700/1700** sur la branche, sur `develop` (`fc561bb`) et sur la release
  au SHA exact, tous deux **sans fichier de clé IA** (`HOME` temporaire). Un premier passage branche avait
  1 échec (pilote italien incomplet pour les nouvelles clés) → traductions IT ajoutées, vert ensuite.
- Navigateur (serveur de test port 3101, comptes isolés, Chromium headless, PC 1280×900 + téléphone 390×844) :
  PC → téléphone (PC en pause avec le bouton, au-dessus de la fenêtre PvP après correction du z-index) ;
  bail du téléphone expiré → le PC ne reprend pas (heartbeat `canResume:false, displaced:true`, prise auto 409) ;
  téléphone toujours actif ; bouton sur le PC → PC actif, téléphone en pause au retour au premier plan.
  **Rune via l'icône 🔮 sur une page fraîche sans passer par la boutique**, avec un ancien contrôleur existant :
  200, 1 rune débitée, effet 10 blocs (ce cas renvoyait 409 avant).
- Tests automatisés couvrant : PC→mobile→PC, ancien onglet actif/inactif, expiration, reprises simultanées,
  déconnexion ailleurs (pas de sauvegarde obsolète), rune refusée à l'ancien PC et sans signature sans débit,
  même clé = un seul débit, second effet refusé ; les suites existantes (#35 rafales, coffres, bombes #146,
  runes #144, Auto-Dig hors ligne #132, sauvegardes/révisions #18) restent vertes.
- Non vérifié par moi : un vrai téléphone (Safari/Chrome mobile, PWA installée) — c'est la recette ci-dessous.
- Impact données joueurs : aucune donnée modifiée ; seule une table ajoutée (vide au départ).

## 6. Déploiement

- Copie de la base de production démarrée avec la release (port 3122) : `/health` OK, version `fc561bb`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`,
  `play_controllers` **identiques** ; copie supprimée.
- `main` avancé `4d4f78f → fc561bb` (avance rapide), `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261219-150151-pre-deploy-fc561bb.sqlite`, santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+fc561bb` ;
  journal sans erreur ; `pragma quick_check` = ok ; empreintes identiques à l'avant-déploiement ; chargement
  Chromium PC + mobile sans erreur JS, bouton traduit, fenêtre z-index 1300.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4d4f78f` + `sudo systemctl restart dig` (la table
  ajoutée est ignorée par l'ancien code).
- GitHub Actions : branche `6476639` success (run 50492557263) ; develop `fc561bb` success (run 50494284860) ;
  main `fc561bb` : voir le commentaire du ticket (run 50496309351).

### Test fonctionnel à faire par le propriétaire

1. Ouvre Dig sur le PC (connecté), puis sur le téléphone : le téléphone joue tout de suite ; au retour sur le PC,
   la fenêtre « Partie ouverte sur un autre appareil » apparaît avec **« Reprendre la partie sur cet appareil »**.
2. Sur le téléphone, **recharge la page puis touche directement l'icône 🔮** (sans ouvrir la Boutique) →
   « Activer » : la rune s'active (10 blocs), plus de message « autre appareil ».
3. Mets le téléphone en veille 1–2 minutes en laissant le PC ouvert au premier plan, puis rallume-le : le
   téléphone a toujours la main (le PC ne l'a pas reprise seul) ; active une rune ou une bombe : accepté.
4. Sur le PC, touche « Reprendre la partie sur cet appareil » : il reprend exactement la progression du
   téléphone ; revenu sur le téléphone, la fenêtre de pause s'affiche avec le même bouton.
5. Contrôle : pièces, runes/bombes en stock et classement identiques entre les deux appareils (aucun double
   débit ni perte).

## 7. Choix techniques faits seul

- Signature centralisée dans `_apiFetch` (liste des routes contrôlées) plutôt que corriger chaque module :
  aucun futur raccourci ne pourra plus oublier le `controllerId`. Le serveur garde le refus des requêtes non
  signées quand une page est active (protection #35 contre les vieux onglets).
- « Évincé = jamais de reprise automatique » mémorisé **côté serveur** : protège aussi des onglets ouverts
  avant cette mise à jour (ancien code de reprise automatique).
- Le bouton recharge la page (prise de main + relecture de la sauvegarde serveur) plutôt qu'une reprise en
  place : tous les modules (runes, bombes, PvP, village…) repartent de l'état serveur, sans état obsolète.
- Pas de reprise automatique quand une page revient au premier plan : sinon deux écrans allumés se
  reprendraient la main en boucle. Le bouton est montré immédiatement à la place.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Restant / suites proposées (Après lancement)

- Option : reprise en place sans rechargement (plus rapide sur mobile) si le rechargement gêne en recette.
- Le texte d'aide « Pourquoi le jeu me propose « Jouer ici » ? » garde l'ancien libellé générique (onglets).
