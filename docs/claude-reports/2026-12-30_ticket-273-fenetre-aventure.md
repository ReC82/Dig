# #273 — « Partir à l'aventure » : écran sombre sans fenêtre

1. **Ticket** : [#273](https://github.com/ReC82/Dig/issues/273) — [P1][BUG/PC] « Partir à l'aventure » assombrit l'écran sans afficher la fenêtre.
2. **État réel** : **EN LIGNE — BÊTA RÉELLE (tous)**, `6a7f7af` (30/12/2026 11:31), en attente de recette. Classement : **Bloquant MVP public** (parcours bloqué pour tout joueur équipé d'un bloqueur de publicité).

Déjà livré : aventures et Exploration (#188, #253) → Cette session : la fenêtre s'affiche aussi avec un bloqueur de publicité.

## 3. Cause et correction

- **Cause** : le contenu de la fenêtre portait la classe `adv-box` et son titre l'identifiant `adv-title` (« adv » pour *adventure*). EasyList, la liste des bloqueurs de publicité
  (uBlock Origin, AdBlock, AdGuard…), masque ces deux noms, compris comme *advertisement*. Le voile, nommé autrement, restait seul à l'écran.
- **Pourquoi surtout sur PC** : les bloqueurs y sont courants. Sans bloqueur, l'ancienne version s'affichait correctement au même format : ni la taille d'écran, ni l'empilement, ni une erreur de script n'étaient en cause.
- **Certitude** : le symptôme est reproduit à l'identique avec les vraies listes (contenu 0×0, voile présent). La présence d'un bloqueur sur le PC du propriétaire est déduite, pas constatée.
- **Correction** : ces classes deviennent `xpl-…` (`public/js/adventures.js`, `creatures.js`, `public/css/adventures.css`, `diglings.css`). Aucune règle, durée, dépense ni donnée ne change ; aucun code serveur modifié.
- **Même famille que #46**, dont le test ne lisait pas les noms créés en JavaScript : `test/adblock-ui.test.js` contrôle maintenant tout le code joueur. Règle écrite dans `docs/PUBLICITE.md`.

| Avant (PC, bloqueur actif) | Après |
|---|---|
| ![avant](ticket-273/avant-pc.jpg) | ![après](ticket-273/apres-pc.jpg) |

## 4. Où, et comment le rejouer

- `develop` : `6a7f7af` ; branche `fix/273-fenetre-aventure` (`64e6852`).
- `node --test test/adblock-ui.test.js` (échoue sur l'ancien code), puis `test/e2e/adventure-window-273.e2e.js` sur un serveur de test ; `DIG_E2E_FILTERS=<dossier de listes>` pour les vraies listes.

## 5. Vérifications

- **Parcours navigateur : 121/121**, avec 56 798 règles réelles (EasyList, EasyPrivacy, Fanboy, AdGuard, listes française et néerlandaise), à 1024, 1366, 1920, tablette 820, 390 et 320 :
  - fiche et Exploration, depuis la Collection et depuis le village : contenu affiché, bouton réellement au premier plan, rien ne dépasse ;
  - croix et Échap : fenêtre fermée, page utilisable ; focus rendu au bouton contrôlé avec Échap ;
  - ouverture, annulation et rechargement : aucun départ, aucune énergie dépensée ; double clic sur « Envoyer » : un seul départ, ⚡40 une fois ;
  - Digling en expédition : départ non proposé, sortie intacte ; autres fenêtres (Amis, Essais rapides, Grottes) affichées.
- **Audit du jeu entier** : aucun autre nom de l'interface joueur n'est masqué par ces listes ; aucune des 2 120 adresses examinées (fichiers et API, deux domaines) n'est bloquée.
- **Tests locaux** : profil STANDARD, 87/368 fichiers, 824/824 verts, 4 min 18 s (arbre `a1fbc28aa363`) ; preuve réutilisée pour develop et la release.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52730271537) success ; [develop](https://github.com/ReC82/Dig/actions/runs/52730992860) success, « Verdict (STANDARD · preuve réutilisée 64e6852) » ; main : [success](https://github.com/ReC82/Dig/actions/runs/52731407021).
- **Anciens parcours relancés** : #252 vert après une relance de trois parties, bloquées au chargement quand deux suites tournaient ensemble. #253 : une partie relancée de même, et **deux contrôles restent en échec** : ils attendent « 30 min »
  alors que #254 raccourcit les sorties (29 min 8 s). C'est l'attente du script qui est périmée, sans lien avec ce ticket ; non modifiée. Le parcours #188 n'a pas été rejoué.
- **Non vérifié** : une vraie extension installée (les règles de masquage sont appliquées telles quelles dans Chromium), Firefox, Safari, le compte du propriétaire.

## 6. Déploiement

- Sauvegarde vérifiée `dig-20261230-113115-pre-deploy-6a7f7af.sqlite` ; aucune migration ; copie de la base : empreintes identiques avant et après démarrage, et en production après la mise en ligne.
- Les deux domaines répondent 200 en `1.0.0+6a7f7af`, base saine, aucun message d'erreur. En production, visiteur + EasyList : contenu affiché en 640×768.
- **Retour arrière** : `aa97acf` (code seul).

**Test à faire (30 s, sur le même PC, bloqueur laissé actif)** : recharger la page → Collection → Diglings → un Digling prêt → Activité → « Partir à l'aventure » : la fenêtre s'affiche avec « 2 h · ⚡40 ». La fermer avec Échap : rien n'est parti ni dépensé.

## 7. Choix techniques

- Renommer plutôt que contourner le bloqueur : simple, durable, sans effet sur les vraies publicités.
- `is-adv` et `trd-pub` conservés : aucune liste ne les vise, exception écrite dans le test. L'administration garde quelques noms de ce type (`#ad-enabled` est visé par EasyList) : hors périmètre, signalé.
- **Changelog joueur** : `2026-12-30-fenetre-aventure` (correction). **Bientôt** : rien, simple correction. **Drapeaux** : aucun changé. **API IA** : aucun appel IA.
- **Recette UX** : U2, U15 et U16 tenus (essentiel visible à 320, 390 et PC ; aucun défilement horizontal ; aucune étiquette bêta) ; mise en page inchangée ; U13 et U14 sans objet, aucun nouveau visuel.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste à réaliser

La recette ci-dessus. Suggestions séparées : mettre à jour les deux attentes du parcours #253 ; renommer `#ad-enabled` dans l'administration.

## Nettoyage (#138)

**Nettoyage fin de ticket #273** : 3 élément(s) supprimé(s) (405.9 Mo) · libre 18.80 Go → 19.19 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-273-giF0r1 (51.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-273/server/data/test-trial-hub-269-3822686.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-6a7f7af (353.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-273 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
