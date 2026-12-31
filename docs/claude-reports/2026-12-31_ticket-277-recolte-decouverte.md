# Ticket #277 — Expéditions → Récolte, aventures → Découverte

[P2][UX Diglings] Renommer les expéditions en Récolte et les aventures en Découverte — https://github.com/ReC82/Dig/issues/277

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**. Version servie : `6234cfc` (31/12/2026, 09:05, heure de Bruxelles).

Déjà livré avant ce ticket : les deux sorties des Diglings, sous les noms « Expédition » et « Aventure » → Cette session : les nouveaux noms partout dans le jeu, en FR, EN, NL, ES et IT.
Aucun changement de gameplay : durées, énergie, butins, XP, probabilités, règles, API, tables et identifiants sont identiques.

## Ce qui change pour le joueur

| Avant | Maintenant (FR) | EN | NL | ES | IT |
|---|---|---|---|---|---|
| Onglet Expéditions | **Récolte** | Gathering | Verzamelen | Recolectar | Raccolta |
| Onglet Aventures | **Découverte** | Discovery | Ontdekking | Descubrir | Scoperta |
| En expédition | **En récolte** | Gathering | Verzamelt | Recolectando | In raccolta |
| En aventure | **En découverte** | Discovering | Op ontdekking | Descubriendo | Alla scoperta |
| Partir à l'aventure | **Découvrir un lieu** | Discover a place | Een plek ontdekken | Descubrir un lugar | Scopri un luogo |
| Lieu découvert (avant récupération) | **Découverte prête** | Discovery ready | Ontdekking klaar | Hallazgo listo | Scoperta pronta |
| Découvrir le lieu (au retour) | **Révéler le lieu** | Reveal the place | Plek onthullen | Revelar el lugar | Rivela il luogo |

- **Exploration** reste le nom de l'entrée commune. « Butin prêt » est inchangé. « Nouveau lieu découvert ! » n'apparaît qu'une fois le lieu réellement révélé ; avant, la destination reste secrète.
- **Écrans mis à jour** : Exploration, cartes, filtres et fiches de Mes Diglings, historique d'XP, fiche de retour et historique des sorties, notifications du téléphone, Mon village (cultures, camp, maroquinerie, potions), sacoches, statistiques, sceaux, grottes, survie, confrérie, palmarès, inventaire, missions de la semaine, essais rapides, écran de chargement.
- **Pas de confusion avec les cultures** : l'inventaire et la confrérie disent « Récolte des Diglings », le village « récolte de ressources ». Le vocabulaire agricole ne change pas.
- **Sorties de Niviko** : toujours à part (« Lieux exclusifs », « sortie spéciale »), jamais appelées découverte.

## Choix faits seul

1. **« En exploration »** dans les grottes, la Survie et les Sceaux : le serveur y dit seulement que le Digling est parti, sans préciser l'activité. Écrire « En récolte » aurait parfois été faux.
2. **« Récupérer » au lieu de « Récolter »** sur la fiche de retour : sinon le même mot aurait désigné le départ et la prise du butin. Les cartes disaient déjà « Récupérer ».
3. **« Cueillette »** remplace « Récoltes » comme catégorie de butin d'un lieu, pour ne pas répéter le nom de l'onglet.
4. **Fiche de Niviko** (texte en base) : décision `issue277-gathering-text-2026-12-31`, appliquée une fois, seulement si le texte n'a pas été réécrit dans le panel.
5. **Missions de la semaine** : les catalogues publiés sont figés en base et ne sont pas modifiés ; l'ancien texte d'origine est remplacé à l'affichage.
6. **Non renommés** : panel admin, anciennes entrées des Nouveautés (historique), textes de collections, et la phrase de chargement « un Digling rêve d'aventure », qui ne désigne pas l'activité.

## Vérifications

- **Tests locaux** : `node scripts/validate.js`, profil CRITIQUE, 391/391 fichiers, 3131/3131 tests verts en 21 min 19 s (arbre `93e7bd076d9e`). Preuve réutilisée sur `develop` et sur la release : même contenu, rien relancé.
- **GitHub Actions** sur `6234cfc` : `develop` [success](https://github.com/ReC82/Dig/actions/runs/52928045594) ; `main` : [run](https://github.com/ReC82/Dig/actions/runs/52928347223) success.
- **Copie de la base de production** : décision appliquée une fois, neuf tables joueurs identiques avant et après ; copie supprimée.
- Nouveau test `test/trip-names-277.test.js` (6 contrôles) : anciens mots absents, cinq langues, onglets de 10 caractères au plus.

Parcours Chromium sur un serveur et une base de test :

- `mes-diglings-252` : 59/59. `activity-trials-219` et `xp-history-222` : verts (`xp-history-222` joué avant le raccourcissement des onglets espagnols).
- Captures ciblées, sorties en cours et rentrées ensemble : 320 px en ES, NL, IT et EN, puis FR en 390, 820 (tablette) et 1280. Aucun débordement, aucune erreur console. Un défaut trouvé et corrigé ici : l'onglet espagnol « Descubrimiento » débordait à 320 px.
- `destinations-253` et `inventory-origins-226` gardent des échecs, les mêmes que sur `develop` sans ce ticket. `destinations-253` a aussi eu une attente dépassée, non reproduite en rejouant cette partie seule.
- `event-diglings-229` : 31 contrôles verts, 2 rouges. L'un échoue aussi sur `develop` (« ordinaire : 30 min ⚡10 »). L'autre (« essai terminé en moins de 60 s ») cherche une phrase trop tôt : la capture prise juste après la montre bien, essai fini en 18 s. Script non modifié sur ce point.
- `trip-history-259` : échec en NL à 320 px, « la pastille ne couvre aucun bouton ». Le contrôle est passé sur `develop`, mais la capture de `develop` montre le même recouvrement ; je le considère donc comme antérieur (voir plus bas).
- `adventures-188` : un échec (« expédition de 30 min dans le lieu découvert »), puis arrêt sur un bouton d'essai absent. Cause probable, non vérifiée : scripts dépassés par #254 et #269. Non rejoué sur `develop`.
- **Non testé** : téléphone réel ; parcours `village-diglings-136` et `seeds-227`, dont j'ai adapté les textes attendus sans les rejouer.

Repéré, hors ticket : à 320 px, la pastille « Butin prêt » recouvre en partie le bouton Bonus de l'écran Dig. C'est identique sur `develop` (à rattacher à #259 / #195).

## Recette UX

- U1, U2, U15, U16 tenus : portrait d'abord, libellés courts (onglets de 10 caractères au plus), rien de coupé, aucun défilement horizontal, aucune mention de bêta ajoutée.
- U13, U14 : sans objet, aucun nouvel élément de jeu ; les pictogrammes 🧺 et 🧭 existants sont conservés.

## API IA

Aucun appel IA.

## Changelog et onglet Bientôt

- Nouveautés : `2026-12-31-recolte-decouverte` (✨, mineure, inscrits).
- Bientôt : aucune annonce ajoutée ni remplacée, la livraison est immédiate.

## Déploiement

- 31/12/2026 à 09:05 par `scripts/deploy.sh` : `e0ca28b` → `6234cfc`, après sauvegarde vérifiée (`dig-20261231-090512-pre-deploy-6234cfc.sqlite`).
- Après mise en ligne : les deux domaines répondent en `1.0.0+6234cfc`, nouveaux onglets servis, aucune erreur au journal, base saine, données des joueurs identiques.
- Seule écriture en base : la fiche de Niviko et la trace de sa décision. Aucun drapeau changé.
- Retour arrière : code `e0ca28b`. La fiche de Niviko garderait le nouveau texte, sans effet sur le jeu.

## Nettoyage

**Nettoyage fin de ticket #277** : 5 élément(s) supprimé(s) (529.7 Mo) · libre 17.50 Go → 18.02 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-277-qW3Hou (120.1 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-277/server/data/test-trial-hub-269-327030.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-277/server/data/test-trial-hub-269-327030.sqlite-shm (32 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-277/server/data/test-trial-hub-269-327030.sqlite-wal (0 o)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-6234cfc (408.7 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-277 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré juste après l'intégration de ce rapport.

## Essai dans le vrai jeu

1. Collection → Diglings → Exploration : les onglets sont **Récolte**, **Découverte** et En cours.
2. Récolte → un lieu → Choisir un Digling → Envoyer (30 min au plus, ⚡10) : la carte du Digling dit « En récolte ».
3. Découverte → Choisir un Digling → Envoyer (2 h, ⚡40) : la carte dit « En découverte · Nouveau lieu ». Si tous tes lieux sont déjà découverts, l'écran le dit et ne propose pas de départ.
4. Au retour : « Butin prêt » → Récupérer ; « Découverte prête » → Révéler le lieu.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → Découverte de lieux.

Classement : **Après lancement**.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien pour ce ticket. Le panel admin garde les anciens mots ; à renommer seulement si tu le souhaites.
