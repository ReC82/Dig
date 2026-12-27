# Ticket #178 — Galerie privée du propriétaire

Ticket : [#178 — [P2][DA] Galerie privée du propriétaire — bestiaire complet et catalogue visuel HTML mobile](https://github.com/ReC82/Dig/issues/178)

## État réel

**Déployé en production (`38800aa`, 26/12/2026 07:24) — en attente de recette.** Branche `feature/178-galerie-proprietaire` (`e05cfb8`), `develop` et `main` : `38800aa`.

## Ouvrir la galerie

**https://dig.lodygames.com/galerie** (ou https://dig.lodylands.com/galerie)

1. Sur le téléphone, dans le navigateur où tu joues, sois connecté à ton compte de jeu habituel (`lody`).
2. Ouvre le lien : la galerie s'affiche directement, **sans code admin**.
3. Ajoute la page aux favoris ou à l'écran d'accueil.

- Déconnecté : la page demande de se connecter au jeu, puis de rouvrir le lien.
- La connexion est propre à chaque navigateur et à chaque adresse : être connecté sur lodygames ne connecte pas sur lodylands. Sur
  iPhone, une icône d'écran d'accueil peut demander sa propre connexion au jeu.
- **Rafraîchir** : automatique à l'ouverture et au retour sur l'onglet ; bouton ↻ sinon.
- **Hors ligne** : bouton ⬇ → un fichier HTML autonome (environ 840 Ko), daté. C'est une copie figée : retélécharge-la pour voir les nouveaux visuels.

## Résultat

- **Diglings** : créature et œuf côte à côte, nom, rareté, type, régime, édition et source (fossile, événement, parrainage, premier
  œuf, recette), reste des éditions limitées, statut (brouillon, illustré, publié, en jeu). Toucher une carte l'agrandit.
- **Bâtiments** : village par niveau, monuments par stade, cultures par stade, avec leur disponibilité.
- Recherche (accents ignorés), filtres type / rareté / régime / statut / source, tri type / nom / rareté, compteurs par type et par source.
- **Visuels manquants signalés**. Aujourd'hui : 1 espèce en brouillon sans visuel ; 9 niveaux de bâtiment sans visuel propre
  (Entrepôt, Atelier, Parcelle cultivable et Fontaine sans illustration ; Maison niv. 2 et Forge niv. 2 à 5 qui reprennent celle du niv. 1).
- **Toujours à jour** : la page relit les catalogues réels du jeu. Aucune liste à maintenir.

Fichiers : `server/ownerGallery.js`, `server/ownerGalleryPage.html` (hors de `public/`), une ligne dans `server/index.js`, deux
lectures exposées par `server/creatures.js` et `server/village.js`, `docs/OPERATIONS.md`, tests.

## Sécurité

- Contrôle **serveur à chaque requête** (page, données, chaque image, export) : session de jeu valide, identifiant **et** pseudo du
  propriétaire relus en base, mot de passe inchangé depuis la connexion. Rien n'est lu dans l'adresse ; aucun jeton dans le lien.
- Anonyme : 401 neutre. Autre inscrit, VIP compris : 404.
- Lecture seule ; aucune route admin ouverte ; aucune protection admin modifiée ; aucune donnée de joueur.
- Pas de cache partagé, pas d'indexation, rien dans le service worker. Une image gardée par le navigateur est revérifiée à chaque usage.
- **Corrigé pendant le développement** : la bibliothèque de sessions peut recréer une session si une réponse est encore en cours pendant
  une déconnexion. Les données, images et export de la galerie ne réécrivent donc jamais la session. Le défaut existe toujours pour
  les autres pages du jeu (rare, antérieur à ce ticket) : voir « Reste à faire ».

**À savoir** : le dépôt GitHub `ReC82/Dig` est **public**. Il contient déjà, depuis les tickets précédents, les images d'origine
(`art/creatures/`) et les noms des espèces. La galerie n'ajoute aucune fuite, mais elle ne rend pas ce contenu secret. De même, les
images du jeu gardent leur adresse publique `/media/icons/<empreinte>`, impossible à deviner et non communiquée par la galerie.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 273/273 fichiers, 2069/2069 verts, 14 min 04 s (arbre `89a313a89e91`) ; preuve réutilisée pour
  `develop` et la release (même arbre).
- **GitHub Actions** : branche success (https://github.com/ReC82/Dig/actions/runs/51907158503), `develop` success
  (https://github.com/ReC82/Dig/actions/runs/51908677943), `main` success (https://github.com/ReC82/Dig/actions/runs/51908908424).
- **Version servie** : `1.0.0+38800aa` sur les deux domaines.
- **`test/owner-gallery-178.test.js`** (8 tests) : propriétaire admis ; anonyme, autre inscrit et VIP refusés malgré paramètres et
  en-têtes falsifiés ; JSON, images et export en accès direct ; déconnexion, mot de passe changé, compte renommé ; aucune écriture en
  base ; aucune donnée de joueur ; mise à jour automatique ; image absente signalée ; service worker.
- **Parcours Chromium** `test/e2e/owner-gallery-178.e2e.js` : 54/54 (320, 390, 1280), sur une copie jetable de la base réelle,
  avec export relu hors ligne et contenu effacé après déconnexion.
- **En production** : page, JSON, export et images refusés (401) sans connexion sur les deux domaines.
- **Non vérifié** : l'ouverture en production avec la vraie session du propriétaire (je n'ai pas ses identifiants) et un téléphone
  physique. L'expiration naturelle d'une session (7 jours) n'a pas été attendue : seuls la déconnexion et le changement de mot de passe ont été testés.

Reproduire : `node scripts/validate.js`, ou `node --test test/owner-gallery-178.test.js` ; le parcours navigateur est décrit en tête de son fichier.

## Recette UX (captures réelles 320 / 390 / PC)

- Tenus : action principale visible sans défilement, aucun texte explicatif par défaut, filtres repliés, cibles d'au moins 36 px (44 px
  pour les commandes principales), aucun débordement horizontal, contraste, état vide, thème sombre Dig, clavier.
- U13 : visuels existants réutilisés ; les pictogrammes des types et des bâtiments sont ceux du catalogue. U14 : sans objet (consultation).
- Les captures montrent le bestiaire : elles ne sont **pas** jointes, le dépôt étant public.

## Déploiement

- `75f5ae4` → `38800aa` par `scripts/deploy.sh` ; sauvegarde vérifiée `dig-20261226-072450-pre-deploy-38800aa.sqlite`.
- Aucune migration : schéma et empreintes des 6 tables joueurs identiques, sur la copie de la base puis en production ; `quick_check` ok ;
  aucune erreur au journal.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 75f5ae4` puis `sudo systemctl restart dig` (aucune donnée concernée).

## Test à faire par le propriétaire

1. Connecté au jeu sur ton téléphone, ouvre https://dig.lodygames.com/galerie : les Diglings s'affichent sans code admin.
2. Cherche un nom, ouvre « Filtres », choisis une rareté ; touche une carte pour l'agrandir.
3. Onglet « Bâtiments » : niveaux, stades et cases « visuel manquant ».
4. Bouton ⬇ : le fichier s'ouvre en mode avion.
5. Navigation privée (non connecté) : la page demande de se connecter et ne montre rien.

Classement : **Après lancement**.

## Choix techniques

- Accès lié à l'identifiant ET au pseudo : le même contrôle que l'œuf de recette (#157). Si le compte est renommé, l'accès se ferme.
- Page unique rendue par le serveur, sans bibliothèque ; le même fichier sert à l'export.
- Monuments et cultures rangés dans l'onglet Bâtiments, avec un filtre.
- Export par bouton plutôt que par e-mail : aucun mail supplémentaire.
- Aucun lien vers la galerie dans le jeu ni dans le panel.

## Suivi

- **Changelog joueur** : aucun (page réservée au propriétaire). **Annonce Bientôt** : aucune, pour la même raison. **Drapeaux** : aucun changement.
- **API IA** : aucun appel IA.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à faire (hors ticket, signalé)

- Course déconnexion / réponse en cours sur les autres pages du jeu (`session-file-store`) : à traiter dans un ticket sécurité.
- Visuels manquants des bâtiments : #167 / #173.

## Nettoyage

`storage-hygiene.js end-ticket 178 --apply` : 2 dossiers de session supprimés (27,4 Mo, dont la copie de la base et les captures),
0 échec ; worktree de release supprimé ; worktree du ticket supprimé après intégration de ce rapport.
