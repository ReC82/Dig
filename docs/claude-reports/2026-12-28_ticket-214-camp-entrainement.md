# Ticket #214 — Camp d'entraînement : niveaux, XP et progression de récolte des Diglings

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `d23c691`

- Ticket : [#214](https://github.com/ReC82/Dig/issues/214) — [P2][Diglings] · classement : **Après lancement**
- Déjà livré : expéditions de 30 min avec bois garanti (#205), sacoche de récolte +1 bois (#213) → Cette session : l'XP et les niveaux des Diglings, le Camp d'entraînement au village et jusqu'à +3 bois par expédition.

## 1. Résultat

- **XP et niveau** : barre sur la fiche de chaque Digling, avec le prochain palier et le gain prévu. Tous les Diglings existants commencent au niveau 1, sans rien perdre. Un niveau acquis ne baisse jamais.
- **Expédition ordinaire** : +5 XP à la récupération du butin, une seule fois.
- **Camp d'entraînement** : village → marteau. Bâtiment 2×2, un seul par joueur, 10 min de chantier.
- **Séances** : 1 h ou 8 h, durée, prix, XP et niveau d'arrivée affichés avant de confirmer. Une séance à la fois ; elle continue hors ligne et l'XP attend sans limite de temps.
- **Pendant une séance**, le Digling ne part ni en expédition ni en grotte ; sa stamina remonte. L'arrêt est possible : l'XP est perdue et les pièces ne sont pas rendues, annoncé avant confirmation.
- **Grottes** : +10 XP par vraie victoire, prêt mais sans effet pour l'instant, car les grottes sont encore un essai gratuit. L'essai ne donne pas d'XP. Aucune récompense de grotte n'a changé.
- **Niviko** ne progresse pas : ses expéditions d'événement restent identiques.

![Camp d'entraînement](img/ticket-214/camp.png)
![Fiche d'un Digling](img/ticket-214/fiche.png)

Fichiers principaux : `server/training.js`, `server/creatureExplore.js`, `public/js/village.js`, `public/js/creatures.js`, `public/admin/training-admin.js`.

## 2. Test rapide d'un passage de niveau (environ 2 h, presque tout en attente)

Il faut 20 XP pour le niveau 2 : une séance courte (10) et deux expéditions (5 + 5).

1. Recharger → Village → marteau → **Camp d'entraînement** → Construire (5 000 pièces, 25 pierres, 8 bois). Attendre 10 min.
2. Pendant ce temps : Collection → Diglings → envoyer le Digling en expédition. Au retour (30 min) : **+5 XP**. Refaire une fois.
3. Ouvrir le camp → choisir le Digling → **Entraîner · 1 h** → Confirmer (500 pièces).
4. Après 1 h → **Récupérer +10 XP** → « Niveau 2 atteint ! ».

Une séance de 8 h suffit aussi, d'un seul coup (2 000 pièces). Le premier bonus de bois arrive au niveau 4.

## 3. Récoltes comparées

Bois moyen par expédition de 30 min ; la durée ne change jamais.

| Niveau | XP totale | Sans sacoche | Avec sacoche (#213) |
|---|---|---|---|
| 1 à 3 | 0 à 50 | 3 | 4 |
| 4 à 6 | 90 à 200 | 4 | 5 |
| 7 à 9 | 270 à 440 | 5 | 6 |
| 10 (maximum) | 540 | 6 | 7 |

**Plafond** : +3 bois par le niveau, +1 par la sacoche, donc +4 au total. Ces bonus s'ajoutent sans se multiplier et sont fixés au départ. Pierre, granite, plantes et graines ne changent pas.

**Temps pour progresser** (`node tools/balance/training-214-sim.js`), en jours jusqu'aux niveaux 2 / 4 / 7 / 10 :

| Profil | 2 | 4 | 7 | 10 | Pièces |
|---|---|---|---|---|---|
| Occasionnel, sans camp | 1,9 | 5,9 | 17,9 | 35,9 | 0 |
| Occasionnel + une longue séance par nuit | 1,3 | 2,3 | 5,3 | 10,3 | 20 000 |
| Régulier | 0,6 | 1,3 | 3,3 | 6,3 | 15 000 |
| Maximum physique | 0,1 | 0,4 | 1,1 | 2,3 | 18 000 |

Le camp est donc facultatif. Les séances se paient uniquement en pièces du jeu.

## 4. Coûts exacts

| Réglage | Valeur | Raison |
|---|---|---|
| Bâtiment | 5 000 pièces, 25 pierres, 8 bois, 10 min | À peine plus que la Maroquinerie ; aucun autre atelier nécessaire |
| Séance courte | 1 h, 500 pièces, +10 XP | Vaut deux expéditions |
| Longue séance | 8 h, 2 000 pièces, +40 XP | Pour la nuit : moins d'XP par heure, aucun retour forcé |
| Courbe | 20 XP, puis +10 à chaque niveau, maximum 10 | Premier niveau le jour même, 540 XP au total |
| Récolte | +1 bois tous les 3 niveaux, 3 au plus | Demandé dans le ticket |

Tout se règle dans Admin → Mon village → Niveaux & forge → **🎯 Niveaux des Diglings et camp d'entraînement** ; le coût du bâtiment, dans l'onglet des bâtiments. Une séance déjà lancée garde ses conditions.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 318/318 fichiers, **2469/2469 verts** en 15 min 43 s (arbre `5f78952adc6c`), preuve réutilisée pour `develop` et la release.
- **Nouveaux tests** : 13 (`test/training-214.test.js`) : courbe, gain unique, gain figé au départ, exclusions, débit, deux appareils, arrêt, cumul avec la sacoche, arrêt d'urgence, réglages, langues. Deux tests existants complétés.
- **Navigateur (Chromium)** : 88 contrôles verts à 320, 390 et PC : construction, séance, double toucher, second appareil, retour hors ligne, passage au niveau 4, bois crédité, arrêt, langues, panel.
- **Défaut trouvé par ce parcours et corrigé avant livraison** : l'écran du camp lisait un solde de 0 pièce et bloquait le bouton « Entraîner ».
- **GitHub Actions** : branche `e47e90a` success (https://github.com/ReC82/Dig/actions/runs/52202620278) ; `develop` `d23c691` success (https://github.com/ReC82/Dig/actions/runs/52204528224) ; `main` `d23c691` success (https://github.com/ReC82/Dig/actions/runs/52204988917).
- **Version servie** : `1.0.0+d23c691` sur dig.lodygames.com et dig.lodylands.com, réponse 200 ; page d'accueil sans erreur JavaScript, image servie, réglages admin et séances refusés sans connexion.
- **Base de production** : nouvelle version puis retour à `7b9c426` essayés sur une copie, supprimée ensuite. Toutes les tables existantes ont été comparées sur la copie, puis en production : seuls changent la décision d'ouverture, le drapeau, le catalogue, l'actualité préparée et les journaux. Comptes, inventaires, Diglings et villages identiques. Sauvegarde vérifiée avant le déploiement, `quick_check` ok.
- **Non vérifié** : un vrai téléphone, la réception de la notification de fin de séance, et une séance complète sur un vrai compte.

## 6. Sécurité, données et retour arrière

- Débit et lancement dans une seule transaction. Le journal d'XP refuse un second crédit pour la même expédition, la même victoire ou la même séance.
- Recette, essai gratuit, abandon et défaite ne donnent jamais d'XP.
- Tables ajoutées : `training_settings`, `training_sessions`, `creature_xp_log`. Rien n'est supprimé ni lié à une saison.
- **Arrêt d'urgence** : Admin → 🧪 Avant-premières → `training` → OFF. Niveaux, XP et séances sont conservés, les Diglings sont libérés.
- **Retour du code à `7b9c426`** : d'abord `training` sur OFF, puis masquer « Camp d'entraînement » dans le catalogue des bâtiments (l'ancien code ne connaît pas le drapeau et le laisserait constructible).

## 7. API IA

1 appel, `gpt-image-2.5-sunburst`, 0,082 USD : le bâtiment, retenu au premier essai.

**À savoir** : le lot d'images du village (#149) est presque à son plafond de 3 USD. Comme pour #213, j'ai utilisé un lot séparé (`village-214.jsonl`), limité à cette image. Aucun plafond relevé, aucun crédit acheté.

## 8. Recette UX

- **Tenus** : action visible avant le premier défilement à 320, 390 et PC (U1), aucun badge bêta ni test ajouté (U2, U15), aucun défilement horizontal (U16), règles derrière ⓘ, confirmation avant dépense, boutons d'au moins 44 px, illustration dédiée (U13), animation courte au gain, coupée si les animations sont réduites (U14).
- **Titre** : le nom du bâtiment s'affiche en entier dès 320 px sur cet écran. Les autres bâtiments gardent le défaut connu (#210).
- **Italien** : les textes du camp dans le village s'affichent en anglais, comme le reste du village.

## 9. Changelog, Bientôt et drapeaux

- Changelog : `2026-12-28-camp-entrainement` (nouveauté).
- Bientôt : aucune annonce, la fonctionnalité est livrée active dans la même session.
- Drapeaux : `training` absent → **public**, ouvert une seule fois par `issue214-training-beta-public-2026-12-28`. Aucun autre drapeau changé. Audit : 38 lignes, 0 restreinte, 0 à examiner, avant comme après.

## 10. Limites et suites

- Une expédition partie avant la mise en ligne ne donne pas d'XP.
- Changer la durée du chantier dans le panel agit aussi sur un camp en cours de construction.
- Compétences, soins, statuts et équipes à trois ne sont pas créés ; ils pourront lire le niveau sans changer ces données.
- Hors ticket : quelques refus de la Maroquinerie (#213) affichent le message général au lieu du message précis.

**Nettoyage fin de ticket #214** : 4 élément(s) supprimé(s) (624.4 Mo) · libre 20.98 Go → 21.58 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-214-0IuiJX (16.1 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-214/server/data/test-214.sqlite (7.2 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-7b9c426 (299.6 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-d23c691 (301.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-214 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- le worktree du ticket est retiré après l'intégration de ce rapport
