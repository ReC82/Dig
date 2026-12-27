# Ticket #183 — Sanctuaire de lithomancie et pierres d'affinité

- Ticket : #183 « [P2][Village] Sanctuaire de lithomancie — incantations et pierres d'affinité pour la forge » — https://github.com/ReC82/Dig/issues/183
- Session DIGORCH du 26/12/2026.

## Mise à jour du 26/12/2026 (soir) — les 17 pierres ont leur illustration définitive

**Statut : EN LIGNE — BÊTA RÉELLE (tous)**, déployé `6277743` le 26/12/2026 à 18:39 (Bruxelles). Classement : **Après lancement**.
Cette section remplace les états, décisions et restes à faire décrits plus bas, qui datent de la recette privée du matin.

### Résultat

- **Les 5 images provisoires sont remplacées** : améthyste, émeraude, diamant, fer météorique et cristal ancien. Même monture que les 12 autres.
- **Tout le monde verra les nouvelles images** : le navigateur garde ces fichiers un an, donc leur adresse change maintenant avec la version des visuels.
  Sans cela, l'ancienne image serait restée chez les joueurs qui l'avaient déjà vue.
- L'outil qui fabriquait les versions teintées est retiré, il ne sert plus.
- **L'ouverture publique n'a pas été refaite** : le Sanctuaire, la Forge en pierres d'affinité et ses 5 niveaux ont été ouverts ensemble par #180
  (`bbb9364`, 26/12 à 13:55). Contrôlé en production : `lithomancy` en `public`, niveaux de Forge sur `on`, niveaux 1 à 5 de la branche Pierre à
  1, 2, 3, 4 et 5 pierres d'affinité.
- Recettes, durées, coûts, stocks et drapeaux : inchangés.

Fichiers : `public/assets/village/v1/affinity-*` (5 pierres, 2 tailles), `art/village/v1/source/` (5 originaux), `server/lithomancy.js`,
`public/js/villageAssets.js`, `tools/village/process-assets.js`, `docs/DA-RATTRAPAGE-167.md`.

### Test à faire (1 min)

1. Ctrl+F5 → 🏡 Mon village → Sanctuaire de lithomancie (à construire si ce n'est pas fait : 15 000 🪙, 40 pierre, 20 grès, 10 charbon).
2. Regarder la grille des pierres, en dépliant « À débloquer » si besoin. Attendu : améthyste violette en cristaux, émeraude verte taillée en
   rectangle, diamant bleu très pâle, fer météorique gris strié, cristal ancien turquoise et rose en spirale.

### Vérifications

- **Tests locaux** : profil CRITIQUE, 288/288 fichiers, **2210/2210 verts** en 14 min 49 s (arbre `fd4ebac01e45`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : branche `1c75dc1` success, suite complète (https://github.com/ReC82/Dig/actions/runs/51981859434) ; develop `6277743` success (https://github.com/ReC82/Dig/actions/runs/51983652573) ; main `6277743` success (https://github.com/ReC82/Dig/actions/runs/51983937703), ces deux derniers avec la preuve de la branche
- **Version servie** : `1.0.0+6277743` sur les deux domaines.
- **Navigateur** (serveur de test) : parcours Sanctuaire → Forge 35/35 ; les 17 images chargées avec la nouvelle adresse, aucune image cassée ni débordement
  à 320, 390 et sur PC.
- Test ajouté dans `test/lithomancy-183.test.js` : chaque pierre a son illustration d'origine et une adresse liée à la version.
- **Non testé** sur un vrai téléphone.

### Déploiement

- `6625e46` → `6277743` par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-183918-pre-deploy-6277743.sqlite`.
- Copie de la base de production : démarrage sain, données des joueurs identiques. Aucune migration, aucune donnée de joueur modifiée.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 6625e46` puis `sudo systemctl restart dig`. Rien à fermer avant : seules des images changent.
- **Drapeaux** : aucun changement. **Changelog joueur** : aucune entrée, car les pierres sont déjà annoncées. **Bientôt** : annonce déjà archivée par #180.

### API IA

5 appels, 5 images retenues au premier essai, `gpt-image-2.5-sunburst`, **≈ 0,41 USD** (estimation). Total du lot #183 : ≈ 1,60 USD. Aucun appel texte.
Les crédits rechargés par le propriétaire fonctionnent.

### Recette UX

Captures 320 / 390 / PC relues. U13 est tenu : plus aucune image provisoire au Sanctuaire. U14 : animation d'incantation inchangée. Reste imparfait : le titre
« Sanctuaire de lithomancie » est tronqué dans la barre du haut à 320 et 390 px.

### Décisions et reste à faire

**Aucune décision nécessaire.** Il ne reste rien à réaliser dans ce ticket, hors ton contrôle visuel.

---

# Historique — recette privée du 26/12/2026 au matin

## 1. État réel

**Déployé en production `aef3f5d` le 26/12/2026 à 09:21** (Bruxelles), **en recette privée pour le compte `lody` seul**, avec des matériaux et des pierres
de test. Les autres joueurs ne voient que l'annonce « Bientôt ». **Aucun coût public de la Forge n'a changé** : le ticket demande une validation
conjointe avec #180 avant tout changement.

**Il manque 5 images sur 20** : les crédits image OpenAI se sont épuisés pendant la session (section « API IA »).

## 2. Résultat

- Nouveau bâtiment **Sanctuaire de lithomancie** : choisir une pierre, voir le coût et la durée, confirmer, revenir la récupérer.
- **17 pierres d'affinité, une par matériau de la Forge.** Elles ne s'obtiennent que par incantation : ni minage, ni coffre, ni rune, ni Auto-Dig, ni
  expédition, ni achat.
- **Cinq niveaux de sanctuaire** ouvrent les pierres par rareté, comme les paliers de la Forge. Aucun niveau ne demande une pierre d'affinité.
- Une incantation à la fois, de 1 à 5 pierres. Le coût et la durée sont proportionnels, le temps avance jeu fermé, rien ne se relance seul.
- Quand c'est prêt, une pastille reste sur la carte du village jusqu'à la récupération.
- En recette, tout va 60 fois plus vite et la construction comme les niveaux sont gratuits.
- Tout se règle dans le panel : 🏡 Mon village → Niveaux & forge → 💠 Sanctuaire.

### Recettes proposées, pour UNE pierre (à valider)

« Minage » = temps de minage manuel pour réunir les ingrédients, au meilleur des profils simulés (30, 122, 300 et 800 m).

| Pierre | Rareté → niveau | Recette | Incantation | Minage (meilleur profil) | 30 m | 122 m | 300 m | 800 m |
|---|---|---|---|---|---|---|---|---|
| pierre | commun → 1 | 5 pierre + 2 charbon | 0,5 h | 19 min | 20 min | 19 min | 34 min | 49 min |
| charbon | peu-commun → 1 | 4 charbon + 3 pierre | 0,8 h | 25 min | 27 min | 25 min | 45 min | 1,1 h |
| gres | commun → 1 | 5 gres + 3 pierre | 0,5 h | 19 min | 20 min | 19 min | 34 min | 50 min |
| minerai_fer | peu-commun → 2 | 4 minerai_fer + 2 charbon | 0,8 h | 39 min | 41 min | 39 min | 1,2 h | 1,7 h |
| granite | peu-commun → 2 | 4 granite + 1 minerai_fer | 0,8 h | 23 min | 24 min | 23 min | 41 min | 59 min |
| quartz | peu-commun → 2 | 4 quartz + 3 gres | 0,8 h | 1,1 h | — | — | 1,2 h | 1,7 h |
| obsidienne | peu-commun → 2 | 4 obsidienne + 3 charbon | 0,8 h | 1,1 h | — | — | 1,3 h | 1,8 h |
| minerai_or | rare → 3 | 3 minerai_or + 3 charbon | 1 h | 42 min | — | 42 min | 1,1 h | 1,5 h |
| minerai_argent | rare → 3 | 3 minerai_argent + 1 quartz | 1 h | 1 h | — | — | 1 h | 1,3 h |
| minerai_platine | rare → 3 | 3 minerai_platine + 2 obsidienne | 1 h | 1,7 h | — | — | — | 1,9 h |
| rubis | epique → 4 | 2 rubis + 4 charbon | 1,5 h | 56 min | — | 56 min | 1,5 h | 1,9 h |
| saphir | epique → 4 | 2 saphir + 1 minerai_argent | 1,5 h | 2 h | — | — | — | 2 h |
| amethyste | epique → 4 | 2 amethyste + 3 quartz | 1,5 h | 2,8 h | — | — | — | 3,2 h |
| emeraude | legendaire → 5 | 1 emeraude + 4 granite | 2 h | 51 min | — | 51 min | 1,4 h | 1,8 h |
| diamant | legendaire → 5 | 1 diamant + 6 charbon | 2 h | 1,7 h | — | 1,7 h | 2,7 h | 3,4 h |
| fer_meteorique | legendaire → 5 | 1 fer_meteorique + 3 minerai_fer | 2 h | 2,5 h | — | — | — | 3,1 h |
| cristal_ancien | legendaire → 5 | 1 cristal_ancien + 3 quartz | 2 h | 4,3 h | — | — | — | 4,6 h |

### Sanctuaire : niveaux proposés (à valider)

| Niveau | Ouvre | Recette | Durée | Minage | Forge équivalente (#180) |
|---|---|---|---|---|---|
| 1 | pierre, charbon, gres | 15 000 🪙, 40 pierre + 20 gres + 10 charbon | immédiat | 2,9 h | — |
| 2 | minerai_fer, granite, quartz, obsidienne | 100 000 🪙, 30 granite + 15 charbon | 3 h | 3,2 h | 250 000 🪙, 1 🔮, 6 h |
| 3 | minerai_or, minerai_argent, minerai_platine | 300 000 🪙, 1 🔮, 30 granite + 15 minerai_fer + 5 minerai_or | 6 h | 4,5 h | 750 000 🪙, 2 🔮, 12 h |
| 4 | rubis, saphir, amethyste | 800 000 🪙, 1 🔮, 10 minerai_or + 8 quartz | 12 h | 3,4 h | 2 000 000 🪙, 3 🔮, 1 j |
| 5 | emeraude, diamant, fer_meteorique, cristal_ancien | 2 000 000 🪙, 2 🔮, 15 minerai_or + 8 minerai_argent + 10 obsidienne | 1 j | 6,3 h | 5 000 000 🪙, 4 🔮, 2 j |

Le sanctuaire coûte environ 40 % des pièces des paliers équivalents de la Forge.

### Forge avec pierres (v3) comparée aux barèmes actuels

Le niveau n demande n pierres, donc 15 pour atteindre +5. v1 = barème actuel ; v2 = allègement proposé par #180 ; v3 = pierres d'affinité.

| Branche | Matériaux des 15 pierres | Incantations | Minage niv. 1 (pierre + forge) | Minage cumul +5 | v2 cumul +5 | v1 cumul +5 | Attente forge + incantations v3 | Attente v1 = v2 |
|---|---|---|---|---|---|---|---|---|
| pierre | 75 pierre + 30 charbon | 7,5 h | 1,4 h | 20 h | 25,5 h | 223,8 h | 6,7 j | 7,7 j |
| charbon | 60 charbon + 45 pierre | 11,3 h | 54 min | 12,7 h | 21 h | 370,9 h | 6,9 j | 7,7 j |
| gres | 75 gres + 45 pierre | 7,5 h | 1,4 h | 20 h | 27,7 h | 240,2 h | 6,7 j | 7,7 j |
| minerai_fer | 60 minerai_fer + 30 charbon | 11,3 h | 1,3 h | 18,5 h | 26,6 h | 506,4 h | 6,9 j | 7,7 j |
| granite | 60 granite + 15 minerai_fer | 11,3 h | 1,5 h | 21 h | 28,4 h | 308,7 h | 6,9 j | 7,7 j |
| quartz | 60 quartz + 45 gres | 11,3 h | 2,2 h | 31,2 h | 47,6 h | 902,3 h | 6,9 j | 7,7 j |
| obsidienne | 60 obsidienne + 45 charbon | 11,3 h | 2,2 h | 31,1 h | 44,3 h | 799,5 h | 6,9 j | 7,7 j |
| minerai_or | 45 minerai_or + 45 charbon | 15 h | 1,8 h | 25,7 h | 29,4 h | 612,8 h | 7 j | 7,7 j |
| minerai_argent | 45 minerai_argent + 15 quartz | 15 h | 2,1 h | 30,4 h | 38,5 h | 993,6 h | 7 j | 7,7 j |
| minerai_platine | 45 minerai_platine + 30 obsidienne | 15 h | 2,8 h | 40,7 h | 50,2 h | 1 606,9 h | 7 j | 7,7 j |
| rubis | 30 rubis + 60 charbon | 22,5 h | 2,1 h | 29,2 h | 34,2 h | 1 145,2 h | 7,4 j | 7,7 j |
| saphir | 30 saphir + 15 minerai_argent | 22,5 h | 3,1 h | 45 h | 58,8 h | 3 133,2 h | 7,4 j | 7,7 j |
| amethyste | 30 amethyste + 45 quartz | 22,5 h | 4 h | 58 h | 68,3 h | 3 896,4 h | 7,4 j | 7,7 j |
| emeraude | 15 emeraude + 60 granite | 1,3 j | 2 h | 28,2 h | 34,8 h | 2 209,8 h | 7,7 j | 7,7 j |
| diamant | 15 diamant + 90 charbon | 1,3 j | 2,8 h | 40,7 h | 48,6 h | 4 339,1 h | 7,7 j | 7,7 j |
| fer_meteorique | 15 fer_meteorique + 45 minerai_fer | 1,3 j | 3,6 h | 53 h | 70,4 h | 7 712,3 h | 7,7 j | 7,7 j |
| cristal_ancien | 15 cristal_ancien + 45 quartz | 1,3 j | 5,4 h | 79,5 h | 103,4 h | 12 800,2 h | 7,7 j | 7,7 j |

### Branche Pierre, niveau par niveau (v3)

| Niveau | Pierres | Matériaux des pierres | Forge | Pièces | Fragments | Incantation + forge |
|---|---|---|---|---|---|---|
| +1 | 1 | 5 pierre + 2 charbon | 8 charbon + 4 minerai_fer | 100 000 | 1 | 0,5 h + 4 h |
| +2 | 2 | 10 pierre + 4 charbon | 12 charbon + 6 minerai_fer | 300 000 | 1 | 1 h + 10 h |
| +3 | 3 | 15 pierre + 6 charbon | 20 charbon + 10 minerai_fer | 800 000 | 2 | 1,5 h + 20 h |
| +4 | 4 | 20 pierre + 8 charbon | 28 charbon + 14 minerai_fer | 2 000 000 | 3 | 2 h + 1,7 j |
| +5 | 5 | 25 pierre + 10 charbon | 40 charbon + 20 minerai_fer | 5 000 000 | 4 | 2,5 h + 3,3 j |

**Lecture** : la v3 demande un peu moins de minage que la v2 dans toutes les branches (Pierre +5 : 20 h contre 25,5 h, et 223,8 h aujourd'hui).
L'attente totale reste proche (6,7 à 7,7 jours contre 7,7), car la Forge v3 a des travaux plus courts.

Limites : chiffres simulés (`node tools/balance/lithomancy-183-sim.js`). Les heures de chaque matériau sont additionnées, donc c'est une borne haute.

### Règles

- Débit et lancement en une seule opération : double clic, renvoi ou second appareil = un seul débit et une seule récupération.
- Si la recette change entre l'affichage et la confirmation, le lancement est refusé sans débit.
- Une pierre déjà lancée reste récupérable même si la recette est mise en pause.
- Une expédition de Diglings ne peut pas être configurée pour rapporter une pierre d'affinité.
- **Le panel refuse d'appliquer la v3 à la Forge tant que le Sanctuaire n'est pas ouvert à tous.**

Fichiers principaux : `server/lithomancy.js`, `server/forgeRecipes.js`, `server/village.js`, `public/js/village.js`, `public/admin/lithomancy-admin.js`.

## 3. Procédure de test (propriétaire, environ 8 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → 🔨 Construire → Sanctuaire de lithomancie, sur un emplacement libre de 2 × 2. Attendu : rien n'est débité.
2. Toucher le sanctuaire. Attendu : trois pierres ouvertes (pierre, charbon, grès), 14 dans « À débloquer ».
3. Choisir la pierre, `+` pour 2, « Lancer l'incantation », Confirmer. Attendu : 10 pierre et 4 charbon de test débités, le maître des pierres s'anime, 1 min.
4. Quitter le village et revenir après 1 min. Attendu : pastille sur le bâtiment, puis « Récupérer ×2 » et stock à 2.
5. « Améliorer au niveau 2 » (gratuit, 3 min). Attendu : fer, granite, quartz et obsidienne s'ouvrent.
6. Forge → Pioche. Attendu : coûts inchangés, aucune pierre demandée.
7. Autre compte : pas de sanctuaire au catalogue.

Stock épuisé : panel → 🏡 Mon village → Niveaux & forge → « Donner un kit de recette ».

Pour les développeurs : `node --test test/lithomancy-183.test.js` et `test/e2e/lithomancy-183.e2e.js` (serveur de test, port 3183).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 276/276 fichiers, **2108/2108 verts** en 14 min 11 s (arbre `72d6564542f0`). Preuve réutilisée pour develop et la
  release, au contenu identique.
- **GitHub Actions** : branche `30a0c9e` success (https://github.com/ReC82/Dig/actions/runs/51920640482) ; develop `aef3f5d` success
  (https://github.com/ReC82/Dig/actions/runs/51920658171) ; main `aef3f5d` success (https://github.com/ReC82/Dig/actions/runs/51921124276).
- **Version servie** : `1.0.0+aef3f5d` sur les deux domaines.
- **Copie de la base de production** : démarrage sain, `quick_check` ok, seuls ajouts : 5 niveaux de sanctuaire et le kit de test.
- `test/lithomancy-183.test.js` (13 tests) : accès, construction, débit unique, rejeu, attente jeu fermé, niveaux et raretés, recette modifiée ou en pause,
  matériau retiré, sources interdites, Forge v3 verrouillée, réglages, réinitialisation, langues et images.
- Parcours Chromium **55/55** : 320 / 390 / PC, FR/EN/NL/ES, double clic, requêtes simultanées, mouvement réduit, mode public simulé avec Forge v3, panel.
- **Défaut trouvé et corrigé pendant la recette** : en néerlandais et en espagnol, le nom du matériau restait en français dans le nom des pierres.
- **Non fait** : essai sur téléphone réel ; attente réelle de 30 min à 2 h (l'heure est avancée dans la base de test).
- Limite : textes en FR/EN/NL/ES seulement, comme le reste du village.

**Données des joueurs** : deux tables ajoutées (`lithomancy_settings`, `village_incantations`) et une ligne au catalogue des bâtiments avec ses cinq niveaux ;
aucune donnée de joueur modifiée.

## 5. Déploiement

- `547bf22` → `aef3f5d`, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-092132-pre-deploy-aef3f5d.sqlite`.
- Après déploiement : 200 sur les deux domaines, aucun redémarrage automatique, aucune erreur trouvée au journal, `quick_check` ok. Comptes, sauvegardes,
  saisons, classements, ligues, suivi des clics, bâtiments et inventaires identiques à la sauvegarde. Décision
  `issue183-lithomancy-owner-recette-2026-12-26` appliquée une fois.
- **Retour arrière** : panel → 🧪 Avant-premières → `lithomancy` sur OFF (pierres et incantations conservées). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep 547bf22` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `lithomancy` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js`. Aucun autre changement.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `sanctuaire-lithomancie` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- **Un catalyseur propre à chaque pierre**, toujours un matériau minable et jamais une autre pierre d'affinité : les recettes varient sans créer de blocage.
- **Pierre, charbon et grès ouverts dès le niveau 1** : la Forge commence par la pierre et le charbon.
- **Les niveaux du sanctuaire sont ceux du moteur du village**, réglables comme ceux des autres bâtiments.
- **Le parcours réel est déjà écrit et testé** : l'ouverture publique se fera dans le panel, sans nouveau code.

## 7. Décisions demandées au propriétaire

1. **Valides-tu les 17 recettes et leurs durées (30 min à 2 h par pierre) ?** Recommandation : oui.
2. **Valides-tu les coûts et durées du sanctuaire ?** Recommandation : oui.
3. **Ouvrir le Sanctuaire et la Forge v3 le même jour, sans passer par la v2 de #180 ?** Recommandation : oui, cela évite deux changements de coûts.
4. **Recharger les crédits image OpenAI ?** Il en faut environ 0,40 USD pour les 5 pierres manquantes ; les versions provisoires conviennent en attendant.

## 8. Reste à faire

- Après validation : réinitialiser la recette (retire le sanctuaire de test), passer `lithomancy` en public (GO + note), appliquer
  `v3-affinite-183` à la Forge avec ses paliers #180, puis entrée de changelog avec `"replacesSoon": "sanctuaire-lithomancie"`.
- À ce moment, tu devras construire un vrai sanctuaire : celui de la recette ne compte pas.
- Générer les 5 pierres manquantes quand les crédits seront revenus.

## API IA

- **15 images retenues au premier essai, ≈ 1,20 USD** (`gpt-image-2.5-sunburst` × 13, `gpt-image-2.5-flare` × 2) : le bâtiment, le maître des pierres au repos
  et en action, 12 pierres. Aucun appel texte.
- **Crédits épuisés** au 16e appel, le 26/12 à 08:53 (Bruxelles) : `insufficient_quota`. Aucun nouvel essai, aucune autre clé.
- **File graphique** : améthyste, émeraude, diamant, fer météorique, cristal ancien. En attendant, chacune est teintée localement à partir d'une pierre
  voisine : même monture, couleur juste, lisible en petit.
- **Journal du lot** : le journal commun du village approchait son plafond de 3 USD par lot. J'ai ouvert un journal propre à #183
  (`village-183.jsonl`), car ce plafond vaut pour chaque lot. À savoir pour ton suivi.
- Total de décembre (`ai-usage.js`), tous tickets : 26,09 USD.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action principale visible sans défiler, textes courts, règles derrière ⓘ, pierres verrouillées repliées, aucun
débordement, animation courte et mouvement réduit respecté (U14), visuels dans le style Dig.
Non parfait : le titre « Sanctuaire de lithomancie » est tronqué dans la barre du haut à 320 et 390 px. U13 partiel : 5 pierres provisoires.

## Nettoyage

`storage-hygiene.js end-ticket 183` : dossier de session (17,2 Mo) à supprimer, exécuté après l'intégration de ce rapport avec le retrait du worktree
`ticket-183`. Déjà supprimés : base de test, copie de la base de production, worktree de release. Le bilan final figure dans le commentaire du ticket.
