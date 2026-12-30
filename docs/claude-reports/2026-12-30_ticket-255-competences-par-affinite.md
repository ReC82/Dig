# Ticket #255 : catalogue de compétences par affinité

**EN LIGNE — BÊTA RÉELLE (tous)** ; essai rapide **EN LIGNE — TEST GRATUIT (tous)**. SHA servi : **`d057923`**

Déjà livré : six sceaux de maîtrise et une seule compétence active par Digling (#232) → Cette session : trois emplacements (attaque, protection, talent), 18 nouveaux sceaux, au moins une attaque et une protection pour chacune des neuf affinités.

## 1. Ticket

[#255, [P1][Diglings/Combat] Catalogue de compétences par élément](https://github.com/ReC82/Dig/issues/255). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

- Six sceaux, une seule compétence active à la fois : elle remplaçait le talent natal.
- « Attaquer » et « Se protéger » étaient identiques pour tous les Diglings.
- Un sceau trouvé pouvait n'aller à aucun Digling du joueur, sans rien pour l'éviter.

## 3. Ce que le joueur voit

- **Compétences d'un Digling** : trois cartes, Attaque, Protection et Talent, avec le choix en cours. « Changer » déplie les autres compétences apprises. L'attaque normale, la garde normale et le talent natal restent toujours possibles.
- **En combat** : toujours trois boutons et une action par tour. La compétence choisie prend la place du bouton quand elle est chargée ; pendant la recharge, le geste normal revient avec « Spéciale : dans 2 tours ». Les chiffres affichés sont ceux du coup.
- **Étagère des sceaux** : rangée par Attaque, Protection et Soutien. Les sceaux inconnus sont regroupés par rareté.
- **Anciens choix conservés** : la compétence active de #232 reste dans l'emplacement Talent. Aucun sceau, aucune compétence apprise n'a changé.

## 4. SHA et procédure de test

SHA intégré à `develop` : `d05792335c03aae3823a1888e2aa2929f2f3d282`. Branche `feature/255-catalogue-competences`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/skills-255.e2e.js`. Simulations : `node tools/balance/skills-255-sim.js`.

Fichiers principaux : `server/wildCaveCombat.js` (moteur unique), `server/sealData.js` (catalogue), `server/seals.js`, `server/skillTrial.js`, `public/js/seals.js`, `public/js/wildCave.js`, `public/admin/seals-admin.js`.

## 5. Compétences en ligne

« Départ » : premier tour où elle peut servir. « Recharge » : une fois tous les n tours. Une protection spéciale garde toujours au moins l'effet de la garde normale (dégâts reçus −70 %).

| Compétence | Emplacement | Rareté | Affinités | Niveau | Effet | Départ | Recharge |
|---|---|---|---|---|---|---|---|
| Frappe fissurante (#232) | Attaque ou talent | commun | toutes | 1 | coup ×1,5 · ignore la carapace et 60 % de la défense | au tour 3 | 3 tours |
| Voile minéral (#232) | Protection ou talent | peu-commun | Roche, Terre, Cristal, Glace | 1 | coup ×1,2 · dégâts reçus −65 % (1 tour) | au tour 2 | 3 tours |
| Ronce vive (#232) | Attaque ou talent | rare | Nature, Terre, Eau, Air | 2 | coup ×0,8 · renvoi ×1,2 (3 tours) | au tour 2 | 4 tours |
| Second souffle (#232) | Talent | rare | toutes | 3 | soin 35 % des PV | au tour 3 | 1 usage par combat |
| Élan cristallin (#232) | Attaque ou talent | épique | Cristal, Feu, Foudre, Glace, Air | 3 | coup ×3 | au tour 4 | 5 tours |
| Rempart astral (#232) | Protection ou talent | légendaire | toutes | 4 | coup ×1 · dégâts reçus −75 % (3 tours) | au tour 2 | 5 tours |
| Garde profonde | Protection | commun | toutes | 1 | dégâts reçus −80 % (1 tour) | dès le départ | 2 tours |
| Éclat de schiste | Attaque | commun | Roche, Terre, Cristal | 1 | coup ×1,6 | au tour 2 | 3 tours |
| Heurt d'argile | Attaque | commun | Terre, Roche, Nature | 1 | coup ×1,2 · ×2 si l'adversaire prend son élan | au tour 2 | 3 tours |
| Manteau d'écorce | Protection | commun | Nature, Terre, Eau | 1 | soin 10 % des PV | au tour 2 | 2 usages par combat |
| Onde des cavernes | Attaque | peu-commun | Eau, Glace, Nature | 1 | coup ×1,3 · autres recharges −1 de plus | au tour 2 | 3 tours |
| Flamme de forge | Attaque | peu-commun | Feu, Roche, Foudre | 2 | coup ×1,4 · ×2,3 à la moitié de ses PV ou moins | au tour 2 | 3 tours |
| Voûte de glaise | Protection | peu-commun | Terre, Roche, Feu | 2 | dégâts reçus −35 % (3 tours) | au tour 2 | 5 tours |
| Remous protecteur | Protection | peu-commun | Eau, Air, Glace | 1 | autres recharges −2 de plus | au tour 2 | 4 tours |
| Tourbillon de garde | Protection | peu-commun | Air, Foudre, Nature | 1 | agit en premier (3 tours) | au tour 2 | 4 tours |
| Concentration | Talent | peu-commun | toutes | 2 | prochain coup ×2,6 | dès le départ | 2 tours |
| Aiguille polaire | Attaque | rare | Glace, Eau, Cristal | 2 | coup ×1,4 · dégâts reçus −30 % (2 tours) | au tour 3 | 4 tours |
| Rafale cisaillante | Attaque | rare | Air, Foudre, Glace | 2 | coup ×1,8 · agit en premier (1 tour) | au tour 2 | 3 tours |
| Couronne de braises | Protection | rare | Feu, Terre, Foudre | 3 | renvoi ×1,1 (2 tours) | au tour 2 | 4 tours |
| Carapace de givre | Protection | rare | Glace, Eau, Air | 3 | bouclier +14 % des PV | au tour 2 | 5 tours |
| Arc des profondeurs | Attaque | épique | Foudre, Feu, Air | 3 | coup ×2,3 · ignore le bouclier | au tour 3 | 4 tours |
| Écran conducteur | Protection | épique | Foudre, Cristal, Air | 3 | prochain coup ×1,8 · autres recharges −1 de plus | au tour 2 | 4 tours |
| Élan d'écho | Talent | épique | toutes | 3 | coup ×1,9 · agit en premier (1 tour) · autres recharges −2 de plus | au tour 3 | 4 tours |
| Rayon prismatique | Attaque | légendaire | Cristal, Feu, Foudre, Glace | 4 | coup ×1,7 · ×3,2 si l'adversaire est au tiers de ses PV ou moins | au tour 2 | 4 tours |

**Limites communes** : le total des multiplicateurs d'un coup est plafonné à ×4 et le bouclier ajouté à 30 % des PV ; deux protections ne s'additionnent pas, la plus forte compte seule ; un effet ne peut pas durer plus que sa recharge. Aucune table de forces et faiblesses entre affinités, aucun effet en duel, au minage ou au classement.

### Trouvailles et économie

- **Fréquence inchangée** : la rareté est tirée d'abord, avec les mêmes chances qu'avant. Le premier sceau à 40 m et le plafond de 4 par jour restent en place.
- **Moins de sceaux inutilisables** : dans une rareté, un sceau qu'un Digling du joueur peut encore apprendre a trois fois plus de chances de sortir.

| Blocs par semaine | Sceaux par semaine | Utilisables sans priorité | Utilisables avec ×3 | Revente si tout est vendu |
|---|---|---|---|---|
| 100 (jusqu'à 150 m) | 1,5 | 70 % | 86 % | 663 pièces |
| 200 (jusqu'à 300 m) | 3,7 | 64 % | 82 % | 2 509 pièces |
| 400 (jusqu'à 700 m) | 8,6 | 60 % | 80 % | 10 238 pièces |

Simulation pour un joueur qui n'a qu'un Digling Nature. La revente reste au même niveau qu'avant (666, 2 635 et 10 499 pièces sans la priorité).

### Force : commun face à rare et légendaire

Vagues franchies dans l'Épreuve des profondeurs, aux niveaux 1, 5 et 10 :

| Équipement | Niveau 1 | Niveau 5 | Niveau 10 |
|---|---|---|---|
| Aucun sceau | 10 | 11 | 14 |
| Communs seulement | 11 | 13 | 14 |
| Rempart astral seul (avant ce ticket) | 10 | 12 | 16 |
| Épiques de Foudre | 13 | 14 | 17 |
| Rayon prismatique, Rempart, Second souffle | 12 | 13 | 16 |
| Meilleur mélange essayé (Élan cristallin, Carapace de givre, Rempart) | 13 | 15 | 21 |

Les gardiens des grottes se battent déjà sans sceau ; les compétences rendent le combat plus court. Une rareté haute aide, sans être nécessaire.

**Pour changer une valeur** : panel → Village & Diglings → Diglings → Grottes → Sceaux. Rareté, poids, niveau, affinités, effets et recharges, avec « Calculer l'aperçu sans enregistrer ». Bornes vérifiées par le serveur ; chaque changement monte la version et reste au journal.

## 6. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 359/359 fichiers, 2845/2845 tests verts en 19 min 39 s (arbre `55581d612436`). Preuve réutilisée pour `develop` et la release, même contenu.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52652329926), sur [develop](https://github.com/ReC82/Dig/actions/runs/52655621169) et sur [main](https://github.com/ReC82/Dig/actions/runs/52655625478).
- **Version servie** : `1.0.0+d057923` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Tests ajoutés (11)**, `test/skills-255.test.js` : six anciens sceaux utilisables, apprentissage universel et par affinité, refus incompatible, jamais deux fois la même compétence, retour au geste normal, une action par tour, garde valable même plus lente, effets identiques en grotte et dans l'Épreuve, combats commencés avant inchangés, demande répétée sans double effet, tirage, réglages, essai isolé pour un compte standard et `lody`.
- **Navigateur** (serveur de test) : 76/76 contrôles à 320 px en français, 390 px en espagnol et PC en anglais au clavier, plus le panel. L'ancien parcours de #232, adapté aux emplacements, passe aussi : 75/75.

### Recette accélérée (#219)

Paramètres → Bêta → « ⚔️ Essayer les compétences de combat ». Un Digling prêté dont tu choisis l'affinité, toutes ses compétences compatibles, trois emplacements et un combat. Joué en 20 à 28 secondes par combat. Attendu : une compétence chargée remplace le bouton, puis le geste normal revient. Mêmes effets et même moteur que le vrai jeu ; rien de réel n'est utilisé ni gagné. Ouvert à tous, même sans Digling.

### Recette UX

- **Tenus** : essentiel visible à 320, 390 et PC, rien de coupé ni de défilement horizontal, détails repliés, aucun mot de développement, boutons d'au moins 44 px, noms accessibles (U1–U12, U15–U17).
- **U13 (visuels)** : 18 illustrations originales, une par sceau, vérifiées en petit et en grand. Aucun placeholder.
- **U14 (animations)** : chaque compétence a son geste dans l'arène ; bouclier, renvoi, élan et initiative ont leur pictogramme pendant leur durée.

### Limites

- **Italien** : comme les six premiers sceaux, les nouveaux textes sont en français, anglais, néerlandais et espagnol ; l'italien affiche l'anglais.
- **Néerlandais** : couvert par les tests de textes, pas par une capture.
- Pas testé sur un vrai téléphone.

### À observer à l'usage, sans bloquer

Les compétences réellement choisies, et la part de sceaux utilisables chez les joueurs qui ont un seul Digling.

## 7. Déploiement et essai du propriétaire

En production depuis le 30/12/2026 à 02:34 (Bruxelles), `c32be20 → d057923`. Sauvegarde vérifiée avant : `dig-20261230-023424-pre-deploy-d057923.sqlite`. Répétition préalable sur une copie de la base : empreintes identiques, copie supprimée. Après : journal sans erreur, base saine ; comptes, sauvegardes, classements, Diglings, sceaux, combats et expéditions identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur sur téléphone et PC. Les écrans connectés ont été vérifiés sur le serveur de test, pas avec un compte réel.

**Migration** : une table ajoutée pour les deux nouveaux emplacements, aucune donnée de joueur réécrite.

**Retour arrière** : d'abord le drapeau « Sceaux de maîtrise » sur OFF dans le panel (tous les combats suivants reprennent les gestes normaux et le talent natal, rien n'est perdu), puis le code `c32be20` si besoin. Ne pas restaurer la base.

**Essai (2 min)**

1. Paramètres → Bêta → « Essayer les compétences de combat ».
2. Choisis Foudre, puis Attaque → Changer → Arc des profondeurs → Combattre.
3. Joue quelques tours : « Attaquer » devient « Arc des profondeurs », puis redevient « Attaquer » pendant la recharge.
4. En vrai : Collection → Diglings → un Digling → Compétence → Changer, puis une grotte.

**Classement** : Après lancement.

## 8. Choix faits seul

- **Trois boutons, pas six** : la compétence remplace le geste normal quand elle est chargée. L'écran reste lisible à 320 px et il n'y a jamais de tour perdu.
- **18 sceaux au lieu de 6 à 10** : c'est ce qu'il faut pour que chaque affinité ait au moins une attaque et une protection.
- **Anciens sceaux** : utilisables comme talent (choix de #232) ou dans leur emplacement.
- **Priorité ×3 aux sceaux utiles** : réglable de 1 à 10 dans le panel ; 1 la supprime.
- **Changelog** : `2026-12-30-competences-affinites` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe. **Point rouge** : aucun, ce n'est pas une nouvelle zone.
- **Drapeaux** : `skills_trial` créé, ouvert en essai gratuit pour tous. `seals` reste ouvert à tous. Aucun autre changement.

### API IA

18 appels `gpt-image-2.5-sunburst`, un par sceau, 1,28 USD estimés, aucun échec ni second essai. Total estimé de décembre : 41,62 USD (`node tools/icons/ai-usage.js`).

## 9. Décisions demandées

Aucune décision utilisateur nécessaire.

## 10. Reste à faire

- #256 (sacoches) reste à traiter à part.

**Nettoyage de fin de ticket** : dossier de session (39,7 Mo), worktree du ticket (347,5 Mo) et worktree de release supprimés ; branche conservée ; aucun échec.
