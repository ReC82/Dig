# Ticket #215 — Résonances : variantes individuelles rares à l'éclosion

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `af6cf88`

- Ticket : [#215](https://github.com/ReC82/Dig/issues/215) — [P3][Diglings] · classement : **Après lancement**
- Déjà livré : œufs fossilisés (#177), incubateur à plusieurs œufs (#216), fiches des Diglings → Cette session : une particularité visuelle rare, tirée une seule fois à l'éclosion.

## 1. Résultat

- **Quatre issues** : Normal 95 %, Résonance rare 4 %, épique 0,9 %, légendaire 0,1 %.
- **Œufs concernés** : ceux trouvés en minant et ceux gagnés dans une vraie grotte. Tous les autres donnent un Digling Normal : œufs de progression, premier œuf, Noël, parrainage, admin, essai, provenance inconnue ou future.
- **Apparence** : halo, lueurs et cristaux ajoutés autour du Digling (turquoise, magenta, ivoire et or). Son illustration n'est pas modifiée. Un Digling Normal ne change pas.
- **Où on la voit** : révélation à l'éclosion, fiche avec badge, liste de la maison, expéditions et aventures. Un filtre apparaît dans Collection → Diglings dès qu'il est utile. Les chances sont expliquées derrière « ⓘ Résonances ».
- **Aucun bonus** : ni récolte, ni stamina, ni combat, ni XP, ni prix. Le bestiaire ne change pas.
- **Panel** : 🥚 Diglings → 🌱 Premier œuf & types → 💎 Résonances : interrupteur, chances (somme exacte de 100 %, changements journalisés), répartition réelle et aperçu des quatre effets sans donner d'œuf.

![Révélation](img/ticket-215/revelation.png)
![Fiche et expédition](img/ticket-215/fiche.png)
![Aperçu du panel](img/ticket-215/panel.png)

## 2. À savoir : la légendaire a peu de chances d'apparaître

Les 9 collections fossiles contiennent **180 œufs en tout**, pour tous les joueurs. Avec les chances demandées, si tous éclosent :

| Résonance | Diglings attendus sur 180 œufs |
|---|---|
| Rare | environ 7 |
| Épique | 1 ou 2 |
| Légendaire | 0,18, soit environ 1 chance sur 6 d'en voir une seule |

Les œufs des grottes augmenteront ce nombre quand les grottes donneront de vrais œufs. Pour l'instant elles sont un essai gratuit, et le jeu ne les cite pas dans l'aide.

## 3. Test à faire (1 min)

1. Panel admin → 🥚 Diglings → 🌱 Premier œuf & types → **💎 Résonances**.
2. Changer de Digling dans la liste : les quatre aperçus doivent être bien distincts. Rien n'est donné ni tiré.
3. Dans le jeu : recharger → Collection → Diglings → tout en bas, **ⓘ Résonances** : les chances sont affichées.

En jeu réel, le premier tirage aura lieu à l'éclosion de l'œuf fossilisé déjà en incubation. Il donnera un Digling Normal 95 fois sur 100.

## 4. Règles garanties par le serveur

- Le tirage se fait dans la même transaction que l'éclosion. Recharger la page, répéter la requête ou ouvrir un autre appareil redonne le même résultat. Une erreur annule tout, et l'œuf reste prêt.
- Rien n'est décidé avant l'éclosion, donc aucun indice ne peut fuir. Un œuf déjà trouvé mais pas encore éclos est éligible.
- Le résultat est figé dans la base et ne peut plus être modifié.
- Les Diglings déjà éclos s'affichent Normaux. Leurs données n'ont pas été réécrites.

Fichiers principaux : `server/resonance.js`, `server/creatures.js`, `public/js/resonance.js`, `public/css/resonance.css`, `public/js/creatures.js`.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 319 fichiers sur 319, 2482 tests sur 2482 verts en 16 min 36 s (arbre `30e3444efe28`). Preuve réutilisée pour `develop` et la release, contenu identique.
- **Tests du ticket** (`test/resonance-215.test.js`, 10) : bornes du tirage, répartition sur le million de cas, provenances permises et interdites dont les six œufs de progression, répétition, panne, permanence, réglages du panel.
- **Parcours navigateur** (`test/e2e/resonance-215.e2e.js`) : tout réussi, avec une vraie éclosion sur un serveur de test, en 320, 390 et PC, dans les 4 langues, animations réduites et panel compris.
- **GitHub Actions** : succès sur les trois runs : [branche](https://github.com/ReC82/Dig/actions/runs/52212748230), [develop](https://github.com/ReC82/Dig/actions/runs/52214791430) et [main](https://github.com/ReC82/Dig/actions/runs/52214795444).
- **Copie de la base de production** : 10 tables comparées avant et après démarrage, identiques. Une colonne et un déclencheur ajoutés.
- **Non vérifié** : vrai téléphone, et Résonance obtenue par un vrai joueur.

## 6. Déploiement

Déployé le 28/12/2026 à 04:10 : `cd491c9` → `af6cf88` (branche `feature/215-resonances`, SHA `af6cf88` sur `develop`). Sauvegarde vérifiée `dig-20261228-041005-pre-deploy-af6cf88.sqlite`. Les deux domaines répondent 200 avec la version `1.0.0+af6cf88`, la base est saine, et les 10 tables comparées sont identiques à la sauvegarde.

Retour arrière : couper « Tirage actif » dans le panel suffit (les éclosions suivantes sont Normales, les Résonances obtenues restent). Le code précédent fonctionne aussi avec la nouvelle colonne.

Drapeau `creatures:resonance` : absent → **ouvert à tous**, par la décision unique `issue215-resonances-2026-12-28`. Un OFF fait dans le panel n'est jamais rejoué.

## 7. API IA

3 appels, `gpt-image-2.5-flare`, 0,21 USD, aucun échec : un cristal par niveau, retenu au premier essai. La même image sert au badge, au pied du Digling et à l'annonce. Aucune image par espèce.

## 8. Recette UX

- **Tenus** : aucun badge bêta (U15), aucun défilement horizontal à 320, 390 et PC (U16), détails derrière ⓘ, filtres d'au moins 44 px avec nom complet pour les lecteurs d'écran, visuels dédiés (U13), révélation courte et effet immobile si les animations sont réduites (U14).
- **Limite** : le combat des grottes n'affiche pas la Résonance.
- **Italien** : les nouveaux textes s'affichent en anglais, comme le reste des écrans Diglings.

## 9. Changelog et Bientôt

- Changelog : `2026-12-28-diglings-resonances` (nouveauté). Il ne parle que des œufs trouvés en minant.
- Bientôt : aucune annonce, la fonctionnalité est livrée active le jour de son démarrage.
- Point rouge : aucun, ce n'est pas une nouvelle zone du jeu.

## 10. Choix techniques

- **Résonance séparée de la « variante » existante** : cette dernière (« Dorée », « Fleurie »…) fait partie de la fiche de chaque espèce depuis #135. La fusionner aurait changé des règles en place.
- **Liste fermée de provenances** : une nouvelle source d'œufs donne du Normal tant qu'on ne l'ajoute pas explicitement.
- **Chances en parts par million** : la somme de 100 % est exacte, sans arrondi.

## 11. Décision facultative

1. **Garder les chances actuelles ?** Recommandation : oui, la légendaire reste un événement exceptionnel. Autre option : rare 8 %, épique 2 %, légendaire 0,5 %, soit environ 14, 4 et 1 sur 180 œufs. Le changement se fait dans le panel et ne touche que les éclosions suivantes.

## 12. Reste à faire

Rien dans ce ticket.

## 13. Nettoyage

**Nettoyage fin de ticket #215** : 2 élément(s) supprimé(s) (307.6 Mo) · libre 21.47 Go → 21.77 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-215-t0gn7i (4.5 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-215 (303.1 Mo)
