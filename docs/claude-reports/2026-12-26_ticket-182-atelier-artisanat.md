# Ticket #182 — Atelier d'artisanat et clés des coffres de la mine

- Ticket : #182 « [P2][Village] Atelier d'artisanat — fabriquer des clés spécifiques aux coffres de la mine » — https://github.com/ReC82/Dig/issues/182
- Session DIGORCH du 26/12/2026.

## 1. État réel

**Déployé en production `547bf22` le 26/12/2026 à 08:37** (Bruxelles), **en recette privée pour le compte `lody` seul**, avec des ingrédients et des
clés de test. Les autres joueurs ne voient ni l'atelier ni le bouton, seulement l'annonce « Bientôt ». L'ouverture publique attend ta validation des
recettes et de la règle de classement, comme le demande le ticket.

## 2. Résultat

- Nouveau bâtiment **Atelier d'artisanat** (niveau 1) : choisir une clé, voir les ingrédients, le résultat et la durée, confirmer, revenir chercher les clés.
- Dans la mine, un bouton clé avec la quantité apparaît à côté du bloc **sur un coffre seulement**, à la place de la bombe. Sans clé, il mène à l'atelier.
- Il existe trois coffres dans la mine, donc trois clés. Les coffres de la boutique ne sont pas concernés.

### Recettes proposées (à valider)

| Clé | Ouvre | Recette | Durée | Ingrédients : revente / achat | Contenu moyen du coffre (inchangé) |
|---|---|---|---|---|---|
| Clé de vieille caisse | Vieille caisse | 1 lingot de fer + 5 pierre | 5 min | 8 880 / 22 200 pièces | 191 pièces, 0,01 fragment |
| Clé de coffre en bois | Coffre en bois | 2 lingots + 5 granite | 15 min | 18 760 / 46 900 pièces | 290 pièces, 0,03 fragment |
| Clé de coffre en fer | Coffre en fer | 3 lingots + 2 minerai d'or | 30 min | 31 840 / 79 600 pièces | 458 pièces, 0,14 fragment |

- Un lot à la fois, de 1 à 5 clés ; au plus 10 clés de chaque type. En recette, tout va 60 fois plus vite.
- Construction prévue : 8 000 pièces, 30 pierre, 20 granite, 10 minerai de fer. En recette, rien n'est débité.
- Tout se règle dans le panel : 🏡 Mon village → Niveaux & forge → 🗝️ Atelier d'artisanat.

### Viabilité (`node tools/balance/chest-keys-182-sim.js --runs 5`)

| Profil | Casser un coffre, pioche pleine (moyen / 1 sur 10) | Pioche émoussée (moyen / 1 sur 10) | Lingots par heure | Temps gagné par heure |
|---|---|---|---|---|
| Début (30 m) | 8 s / 13 s | 0,4 / 0,6 min | 2,6 | 22 s |
| 122 m | 14 s / 24 s | 1 / 1,8 min | 2,8 | 38 s |
| 300 m | 20 s / 34 s | 2 / 3,4 min | 1,5 | 31 s |
| 800 m | 42 s / 96 s | 5,6 / 12,8 min | 1,1 | 44 s |

- **Aucune boucle rentable** : les ingrédients valent de 45 à 70 fois les pièces du coffre, même à la revente.
- **Une clé est un confort, pas un gain.** Elle rapporte moins d'une minute par heure de jeu, car les PV d'un coffre ne dépendent pas de son type.
  Elle devient utile avec une pioche émoussée ou un coffre très résistant. Si elle te paraît trop chère, 1 / 1 / 2 lingots reste sans boucle.
- Limite : ces chiffres sont simulés ; très peu de joueurs possèdent du fer aujourd'hui.

### Règles

- **Une clé ouvre le coffre visé avec le même tirage que si on le cassait** : même contenu, +1 m, bloc suivant normal.
- **Classement (proposition prudente)** : le coffre ouvert par clé ne compte jamais comme bloc manuel. Il fait avancer d'un mètre, donc la profondeur.
- Aucune chance d'œuf, aucune jauge de Rage, aucune charge de pioche.
- Mauvaise clé, bloc changé, duel, vérification anti-triche ou autre appareil : refus **sans débit**.
- Un coffre ne s'ouvre qu'une fois, même avec la Rage ou un second appareil. Si le jeu se ferme après le débit, le coffre s'ouvre au retour.
- Les clés restent d'une saison à l'autre ; ni achat, ni vente, ni échange.
- PV, probabilités, récompenses et prix des coffres n'ont pas changé.
- **En recette, l'ouverture est simulée** : tu vois le vrai contenu, une clé de test est débitée, mais rien n'est crédité et le coffre reste en place.

Fichiers principaux : `server/chestKeys.js`, `server/chestKeyRoutes.js`, `public/js/chestKeys.js`, `public/js/village.js`, `public/js/main.js`,
`public/admin/chest-keys-admin.js`.

## 3. Procédure de test (propriétaire, environ 8 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → 🔨 Construire → Atelier d'artisanat, sur un emplacement libre de 2 × 2. Attendu : rien n'est débité.
2. Toucher l'atelier. Attendu : 12 lingots, 30 pierre, 30 granite et 10 minerai d'or de test au départ (les lingots sont partagés avec la fonte #181).
3. Fabriquer 2 clés de chaque type (5, 15 puis 30 s par clé) et les récupérer. Le kit suffit exactement.
4. Retour à la mine, creuser jusqu'à un coffre. Attendu : bouton clé à gauche du bloc, avec la quantité.
5. Toucher le bouton, puis « Ouvrir ». Attendu : la clé tourne, le contenu s'affiche avec « 🧪 essai, rien n'est crédité », le coffre reste en place.
6. Casser ce coffre normalement. Attendu : le même contenu, cette fois crédité.
7. Autre compte : ni atelier, ni bouton.

Stock épuisé : panel → 🏡 Mon village → Niveaux & forge → « Donner un kit de recette ».

Pour les développeurs : `node --test test/chest-keys-182.test.js` et `test/e2e/chest-keys-182.e2e.js` (serveur de test, port 3182).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 275/275 fichiers, **2095/2095 verts** en 14 min 07 s (arbre `81ee36f52e10`). Preuve réutilisée pour develop et la
  release, au contenu identique.
- **GitHub Actions** : branche `94fc20e` success (https://github.com/ReC82/Dig/actions/runs/51914781625) ; develop `547bf22` success
  (https://github.com/ReC82/Dig/actions/runs/51916249502) ; main `547bf22` success (https://github.com/ReC82/Dig/actions/runs/51916488456).
- **Version servie** : `1.0.0+547bf22` sur les deux domaines.
- **Copie de la base de production** : démarrage sain, `quick_check` ok, empreintes identiques.
- `test/chest-keys-182.test.js` (16 tests) : accès, construction, débit unique, rejeu, attente jeu fermé, plafonds, bon coffre seulement, refus sans débit,
  duel et anti-triche, exclusion avec la Rage, mètre crédité une fois, aucun bloc manuel, même tirage, réglages, arrêt d'urgence, réinitialisation.
- Parcours Chromium **62/62** : 320 / 390 / PC, FR/EN/NL/ES, double clic, requêtes simultanées, F5 après débit, mouvement réduit, mode public simulé, panel.
- **Non fait** : essai sur téléphone réel ; attente réelle de 5 à 30 min (l'heure est avancée dans la base de test).
- Limite : atelier et clés traduits en FR/EN/NL/ES seulement, comme le reste du village.

**Données des joueurs** : cinq tables ajoutées (`chest_key_*`) ; aucune donnée existante modifiée.

## 5. Déploiement

- `a69f08e` → `547bf22`, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-083708-pre-deploy-547bf22.sqlite`.
- Après déploiement : 200 sur les deux domaines, aucun redémarrage automatique, aucune erreur trouvée au journal, `quick_check` ok. Comptes, sauvegardes, saisons,
  classements, ligues, suivi des clics, bâtiments et inventaires identiques à la sauvegarde. Décision `issue182-chest-keys-owner-recette-2026-12-26` appliquée une fois.
- **Retour arrière** : panel → 🧪 Avant-premières → `chest_keys` sur OFF (clés et lots conservés). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep a69f08e` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `chest_keys` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js`. Aucun autre changement.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `cles-coffres` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- **Une seule règle d'ouverture** : le serveur vérifie le coffre et débite la clé, puis le moteur normal du jeu ouvre le bloc. Pas de second système de butin.
- **Ouverture simulée en recette**, pour qu'une clé gratuite ne donne ni pièces ni avance au classement.
- **Chemin réel déjà écrit et testé** : l'ouverture publique se fera dans le panel, sans nouveau code.
- **Petit défaut corrigé au passage** : depuis un autre écran, un raccourci vers un bâtiment déjà construit ouvrait le catalogue au lieu du bâtiment.

## 7. Décisions demandées au propriétaire

1. **Valides-tu les recettes 1 / 2 / 3 lingots et 5 / 15 / 30 min ?** Recommandation : oui pour commencer ; passer à 1 / 1 / 2 lingots si les clés servent peu.
2. **Valides-tu qu'un coffre ouvert par clé ne compte jamais comme bloc manuel au classement ?** Recommandation : oui.
3. **Ouvrir les clés et la fonte (#181) à tous en même temps ?** Recommandation : oui, car les clés demandent des lingots.

## 8. Reste à faire

- Après validation : réinitialiser la recette (retire l'atelier de test), drapeaux `smelting` et `chest_keys` sur public (GO + note), puis entrée de
  changelog avec `"replacesSoon": "cles-coffres"`.
- À ce moment, tu devras construire un vrai atelier : celui de la recette ne compte pas.

## API IA

4 appels image, une image par appel, tous retenus au premier essai : atelier et trois clés (`gpt-image-2.5-sunburst` × 3, `gpt-image-2.5-flare` × 1), soit
**≈ 0,32 USD**. Aucun appel texte. Total de décembre (`ai-usage.js`), tous tickets : 24,90 USD ; crédits non épuisés.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action principale visible sans défiler, textes courts, règles derrière ⓘ, aucun débordement, bouton d'au moins 44 px,
visuels IA dans le style Dig (U13), clé qui tourne et gain joués une seule fois, mouvement réduit respecté (U14).
Non parfait : le titre « Atelier d'artisanat » est tronqué dans la barre du haut à 320 et 390 px. Aucun placeholder restant ; la pastille 🗝️ de la carte est
un pictogramme, comme celles du puits et des cultures.

## Nettoyage

`storage-hygiene.js end-ticket 182 --apply` : dossier de session (27,9 Mo) et base de test (6,1 Mo) supprimés, 0 échec. Worktree de release et copie de la base
déjà supprimés. Le worktree `ticket-182` est retiré après l'intégration de ce rapport.
