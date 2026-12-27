# Ticket #172 — Puits manuel : collecte d'eau et raccordement à l'irrigation

- Ticket : #172 « [P2][Village] Puits manuel — collecte d'eau et raccordement à l'irrigation » — https://github.com/ReC82/Dig/issues/172
- Session DIGORCH du 26/12/2026.

## Ouverture publique du 26/12/2026 (réconciliation, session de 17:05)

**État réel : EN LIGNE — BÊTA RÉELLE (tous).** Le puits est ouvert à tous les inscrits depuis le 26/12/2026 à 15:40, SHA `5c587f1`, en un seul
déploiement avec les cultures (#171) et les butins naturels (#170), selon le GO public groupé du propriétaire du 26/12. En attente de recette.
Les sections 1 à 8 ci-dessous décrivent la première livraison, en recette privée (`acba6ca`) : elles sont remplacées par celle-ci sur l'accès, le
coût (désormais débité), le stock (désormais réel) et les décisions demandées.

- **Cette session n'a rien changé au code et n'a rien redéployé** : le GO était déjà appliqué par #171, qui pilotait l'ouverture.
- **Règles en service** : 5 000 pièces, 40 pierre et 15 argile débités une fois ; un puits par village ; 30 min par seau ; 1 seau par remontée,
  dans le vrai inventaire. Un seau prêt ne se perd pas. Le stock de recette a été archivé puis retiré, rien n'a été converti.
- **Contrôles en production (lecture seule, 26/12 vers 17:10)** : version servie `1.0.0+d1777c1`, qui contient `5c587f1`, code 200 sur les deux
  domaines ; drapeau `crops` en mode `public` ; bâtiment `puits` actif au coût prévu ; décision d'ouverture appliquée une fois ; `quick_check` ok.
- **Usage réel** : aucun puits construit ni aucune culture plantée par un joueur au moment du contrôle. La boucle n'est donc prouvée que par les
  tests de #171 (2184/2184, parcours navigateur 41/41), pas encore par une partie réelle.
- **Tests de cette session** : aucun relancé, pas de code modifié. GitHub Actions sur `d1777c1` : success,
  [main](https://github.com/ReC82/Dig/actions/runs/51972238195) et [develop](https://github.com/ReC82/Dig/actions/runs/51972235722).
- **Test à faire (2 min, puis 30 min d'attente)** : 🏡 Mon village → 🌱 Cultures → Puits → Construire (coût débité une fois) → Descendre le seau →
  30 min plus tard, Remonter le seau : +1 seau d'eau → Arroser une parcelle semée. Une parcelle libre est nécessaire pour le puits.
- **Arrêt d'urgence** : panel → `crops` sur OFF (cultures, puits et stocks conservés).
- **Décisions demandées** : aucune. Les deux questions de la section 7 sont tranchées par le GO (1 seau par remontée, ouverture autorisée).
- **À surveiller** : le puits et une culture demandent deux extensions de terrain (50 000 + 100 000 pièces, plus des matériaux). Prix non modifié.
- **Changelog joueur / Bientôt** : aucune entrée ajoutée ; annonce commune déjà publiée par #171 à 15:50, annonces « Bientôt » archivées.
- **API IA** : aucun appel. **Recette UX** : aucun écran modifié. **Classement** : après lancement.

Détails de l'ouverture : [rapport #171](2026-12-26_ticket-171-cultures-village.md).

## 1. État réel

**Déployé en production `acba6ca` le 26/12/2026 à 06:34** (Bruxelles), **en recette privée pour le compte `lody` seul**. Les autres joueurs
ne voient rien de nouveau dans le village, sauf l'annonce « Bientôt ». L'ouverture publique attend la validation de la boucle complète.

## 2. Résultat

Le puits est un bâtiment de 2×2 cases. On y descend un seau, on attend, puis on le remonte pour recevoir l'eau, qui sert à arroser les cultures (#171).
Rien n'est automatique.

| Valeur proposée | Réel | En recette (×60) | Où la changer (panel) |
|---|---|---|---|
| Remplissage d'un seau | 30 min | 30 s | 🏡 Mon village → 🌱 Cultures → Puits |
| Eau par remontée | 1 seau | 1 seau | même endroit |
| Coût de construction | 5 000 pièces, 40 pierre, 15 argile | affiché, **non débité** | 🏡 Mon village → Bâtiments → `puits` |
| Nombre de puits | 1 | 1 | même endroit |

Équilibrage : une culture de blé demande 1 seau pour 4 h de pousse, le roncier 2 seaux pour 12 h, la lampiole 3 seaux pour 24 h. Trois parcelles
occupées en continu consomment donc environ 13 seaux par jour (6 + 4 + 3), soit 13 passages au puits. C'est beaucoup pour un joueur qui passe 4 ou 5 fois par
jour : si la recette le confirme, monter à 2 ou 3 seaux par remontée est le réglage le plus simple.

Règles :

- Un seul seau à la fois par puits. L'heure du serveur fait foi, jeu fermé compris. Un seau prêt attend sans limite et ne se répète pas.
- Durée et quantité sont figées à la descente : changer un réglage ne touche pas un seau en cours.
- Un puits mis en pause refuse les nouvelles descentes, mais un seau déjà descendu se remonte toujours.
- Sans eau, la culture se met en pause et sa fiche propose « Aller au puits ».
- L'eau va dans le **stock de test** des cultures, jamais dans l'inventaire réel.
- Le kit de recette ne donne plus d'eau : le puits en est la source. Les seaux déjà présents sur le compte de recette sont conservés.

Fichiers : `server/well.js` (puits), `server/crops.js` (réglages, stock), `server/village.js` (bâtiment de recette), `public/js/village.js` et
`public/css/village.css` (écran), `public/js/villageGrid.js` (état partagé), `public/admin/crops-admin.js`.

## 3. Procédure de test (propriétaire, environ 5 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → 🌱 Cultures → ligne « Puits » → Construire → choisir l'emplacement → « Construire ici ».
   Attendu : pièces et matériaux inchangés.
2. Toucher le puits → « Descendre le seau ». Attendu : le seau descend, décompte de 30 s.
3. Fermer le jeu, revenir après 30 s. Attendu : pastille 💧 sur le puits, « Seau plein ! ».
4. « Remonter le seau ». Attendu : le seau remonte plein, « +1 », stock augmenté d'un seul seau.
5. Planter du blé sur une parcelle libre, puis Arroser. Attendu : un seau en moins et la pousse démarre (environ 4 min), puis Récolter.
6. Vérifier que Collection → 🎒 Inventaire n'a pas changé.

Pour les développeurs : `node --test test/well-172.test.js` et `test/e2e/well-172.e2e.js` (serveur de test, port 3172).

## 4. Vérifications

- **Tests locaux** : `validate.js`, profil CRITIQUE, 272/272 fichiers, **2058/2058 verts** en 13 min 58 s (arbre `530406c445d2`, commit `200fa72`).
  Preuve réutilisée pour develop et la release (même arbre). Un premier passage, arrêté, avait révélé un échec dans `admin-domains-162` (mention ajoutée
  au panel) : corrigé, puis suite complète rejouée.
- **GitHub Actions** : success pour la [branche `200fa72`](https://github.com/ReC82/Dig/actions/runs/51901924167) ; success pour
  [develop `acba6ca`](https://github.com/ReC82/Dig/actions/runs/51903406536) ; success pour [main `acba6ca`](https://github.com/ReC82/Dig/actions/runs/51903647485).
- **Version servie** : `1.0.0+acba6ca` sur dig.lodygames.com et dig.lodylands.com (200).
- `test/well-172.test.js` (9 tests) : temps serveur, double envoi, deux appareils, eau unique, boucle complète avec les cultures, déplacement,
  saison, pause, arrêt d'urgence, réinitialisation limitée à la recette, compte non listé refusé, biens réels inchangés.
- Parcours Chromium : puits **56/56** (320 / 390 / PC, FR/EN/NL/ES, mouvement réduit, panel) ; cultures #171 rejoué **42/42**.
- **Non fait** : essai sur téléphone réel ; remplissage de 30 min en temps réel (l'heure est avancée dans la base de test).
- Limite : le village n'est traduit qu'en FR/EN/NL/ES (déjà le cas avant ce ticket).

**Données des joueurs** : une table ajoutée (`village_wells`) et un type de bâtiment ajouté au catalogue ; aucune donnée existante modifiée.

## 5. Déploiement

- SHA `acba6ca` (avant : `8e98841`). Sauvegarde vérifiée : `dig-20261226-063423-pre-deploy-acba6ca.sqlite`.
- Copie de la base de production : démarrage correct, empreintes de 13 tables identiques, `quick_check` ok ; copie supprimée. Un premier essai de copie
  avait échoué (dossier absent) et son résultat a été écarté.
- Production : mêmes 13 tables (comptes, sauvegardes, classement, saisons, villages, inventaire, stock de test…) identiques à la sauvegarde ; journal sans erreur.
- **Retour arrière** : panel → drapeau `crops` sur OFF (puits, seau et stock conservés, actions fermées). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep 8e98841` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : aucun changement. Le puits suit `crops`, `private` [`lody`], exception déjà documentée ; l'ouverture publique reste
  bloquée dans le code, comme demandé.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `puits-village` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- **Même drapeau et même stock que les cultures** : la boucle s'ouvrira d'un bloc, et l'arrosage de #171 n'a pas été dupliqué.
- **Construction non débitée en recette** : le village du compte de recette est réel, un test ne doit pas coûter de vraies pièces. Le puits est marqué
  « test » et disparaît si le bac à sable `crops` est réinitialisé ; aucun vrai bâtiment n'est touché.
- **Emprise 2×2**, comme la fontaine et l'atelier d'alchimie. Le puits rend sa parcelle non cultivable (règle de #171).

## 7. Décisions demandées au propriétaire

1. **Une remontée doit-elle donner 1 seau ou davantage ?** Recommandation : garder 1 pendant la recette, puis passer à 2 ou 3 si trois
   parcelles demandent trop d'allers-retours.
2. **La boucle graines – eau – cultures est-elle validée ?** Sans cette validation, l'ouverture publique reste bloquée.

## 8. Reste à faire

- Après validation : stock réel, coût réellement débité, sources de graines (#188), entrées de changelog.
- Non commencés, comme demandé : moulin, canalisations, météo, automatisme, eau de meilleure qualité.

## API IA

4 appels image, une image par appel, tous réussis et retenus au premier essai (`gpt-image-2.5-sunburst` et `gpt-image-2.5-flare`) : bâtiment, conduit, seau vide,
seau plein, soit **≈ 0,30 USD**. Aucun appel texte. `ai-usage.js` : décembre 24,36 USD, aucun refus « insufficient_quota ». Provenance dans `art/village/v1/source/`.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action unique visible sans défiler, textes courts, règles derrière ⓘ, aucun débordement, visuels IA dans
le style Dig (U13), descente et remontée jouées une seule fois, mouvement réduit respecté (U14). Aucun placeholder restant pour le puits.

## Nettoyage

Bilan `end-ticket 172 --apply --remove-worktree` : 2 éléments supprimés (280,8 Mo : dossier de session 69,6 Mo, worktree du ticket 211,2 Mo),
0 conservé, **0 échec**. Copie de la base de production et worktree de release supprimés avant.
