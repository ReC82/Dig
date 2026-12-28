# Ticket #224 — [P1][Diglings] Carnivores accessibles et les trois derniers types communs

https://github.com/ReC82/Dig/issues/224 · Session DIGORCH du 28/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `fef17e4`. L'essai rapide qui l'accompagne est en **TEST GRATUIT (tous)**. En attente de ta recette. Classement : après lancement.

Déjà livré : six œufs communs garantis entre 50 et 1 000 m → Cette session : trois œufs de plus (Glace, Air, Foudre), dont le premier vrai carnivore dès 150 m.

### Test à faire en jeu (2 min)
1. Recharge le jeu avec ton compte. **Une seule fenêtre** annonce tes nouveaux œufs : 150, 300 et 600 m si ton record dépasse 600 m.
2. Touche **« Voir mes œufs »**, puis **« Essayer le carnivore (1 min) »**.
3. Couve l'œuf (15 s), fais-le éclore, envoie-le en expédition (3 s), puis « Repartir en expédition » jusqu'à voir **viande sauvage** et **cuir**.

Le tirage est celui du vrai jeu, sans coup de pouce : environ 6 sorties sur 10 rapportent de la viande ou du cuir, et 1 sur 5 du cuir.

## Les trois espèces
| Palier | Digling | Type | Régime | Incubation | Charbon |
|---|---|---|---|---|---|
| 150 m | **Sleeto**, jeune lynx des neiges | Glace | **Carnivore généraliste** | 3 h | 3 |
| 300 m | **Wafto**, gerboise à queue de pissenlit | Air | Herbivore | 7 h | 7 |
| 600 m | **Rumblo**, marcassin d'orage | Foudre | Omnivore | 10 h | 10 |

- **Sleeto en Lisière des bois** : insectes, soie, viande sauvage, cuir, en plus du bois et du matériau garantis. Aux Rives du lac : insectes et poisson.
- **Aucune table de butin modifiée** : le régime suffit. Embrik, Ripplo et les omnivores n'y rapportent toujours ni viande ni cuir.
- **Statistiques** : total entre 130 et 147, comme les six premières espèces.
- **Noms** : inventés, courts, identiques dans toutes les langues. Une recherche web par nom, aucune créature ni aucun jeu trouvé. « Zappik » a été écarté, trop proche d'une créature électrique existante. Ce n'est pas une recherche de marque déposée.

![Les trois Diglings et leurs œufs](img/2026-12-28_ticket-224-diglings.jpg)

## Couverture des types communs : 9 sur 9
| Type | Espèce commune | Source | Régime |
|---|---|---|---|
| Roche | Pebbo | 50 m | Omnivore |
| Nature | Tuftik | 100 m | Herbivore |
| Glace | Sleeto | 150 m | Carnivore |
| Feu | Embrik | 200 m | Carnivore, insectivore |
| Air | Wafto | 300 m | Herbivore |
| Eau | Ripplo | 400 m | Carnivore, piscivore |
| Foudre | Rumblo | 600 m | Omnivore |
| Terre | Clayto | 750 m | Herbivore |
| Cristal | Glinto | 1 000 m | Omnivore |

Les autres raretés relèvent de #225.

## Règles
- **Garantie** : un œuf par palier et par compte, à vie, selon la profondeur validée par le serveur. Les six anciens paliers ne changent pas.
- **Joueurs actuels** : rattrapage à la prochaine connexion ou sauvegarde. Sur la copie de la base, 5 comptes ont droit à l'œuf de Glace, 3 à celui d'Air et 1 à celui de Foudre.
- **Exclus** : les invités. Une vérification anti-triche en attente reporte l'œuf sans le perdre.
- **Résonance** : toujours normale, comme les autres œufs garantis.
- **Écrans** : la carte des paliers passe à 9 œufs sur deux lignes, sans défilement horizontal. Noms cachés jusqu'à l'éclosion, y compris dans l'essai, où le Digling reste en silhouette.

## Vérifié automatiquement, recette rapide, reste à observer
- **Automatique** : chaque palier 1 m avant puis à l'heure, aucun doublon (rechargement, second appareil, nouvelle saison), éclosion refusée une seconde avant 3 h puis acceptée, vraie sortie de 30 min avec bois et matériau.
- **Recette rapide** : l'essai ci-dessus, 21 s dans le parcours automatique. Durées ÷ 720, mêmes barèmes ; aucun œuf, charbon, Digling ni butin réel touché (base entière comparée avant et après).
- **À observer à l'usage, sans bloquer** : l'éclosion réelle de 3 h et la première expédition réelle de ton Sleeto.

## Réglages choisis seul, tous modifiables
- **Durées** 3, 7 et 10 h : 3 h vient du ticket, les deux autres s'intercalent entre les paliers voisins. Panel → 🥚 Diglings → Espèces & visuels.
- **Paliers** 150, 300 et 600 m : ta proposition, telle quelle.
- **Essai** : panel → 🧪 Avant-premières → « Carnivore de Glace (essai rapide) » pour le couper.

## Validation
- **Tests locaux** : profil CRITIQUE, 328/328 fichiers, 2 567 tests verts, 16 min 24 s (arbre `647d57a4378e`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **Un premier passage a été arrêté** sur 3 échecs réels : l'outil d'audit des drapeaux plantait sur une base partielle. Corrigé, puis suite complète relancée.
- **GitHub Actions** : vert sur la branche (https://github.com/ReC82/Dig/actions/runs/52347085936) et sur `develop` au SHA livré (https://github.com/ReC82/Dig/actions/runs/52350337883). Vert aussi sur `main` (https://github.com/ReC82/Dig/actions/runs/52350755461).
- **Version servie** : `1.0.0+fef17e4` sur les deux adresses.
- **Nouveaux tests** : `test/common-types-224.test.js` (4) et un cas de plus dans `test/activity-trials-219.test.js`.
- **Parcours navigateur** : `test/e2e/common-types-224.e2e.js`, vert en 320 (FR), 390 (NL, ES) et PC (EN) ; `progress-eggs-206.e2e.js` adapté à 9 paliers et vert.
- **Non testé** : téléphone réel ; entrée de l'essai depuis l'Incubateur du village, non relue en capture.

## Déploiement
- Sauvegarde vérifiée : `dig-20261228-184548-pre-deploy-fef17e4.sqlite`. Aucun compte, sauvegarde, œuf ou Digling perdu.
- Copie de la base de production : données existantes identiques après démarrage, rattrapage joué deux fois sans doublon, copie supprimée.
- Retour du code : `7802a7c`, démarré avec succès sur la copie contenant déjà les nouvelles espèces. Le plus simple en cas de souci reste l'interrupteur du panel (🥚 Diglings → 🌱 Premier œuf & types) ; il coupe les neuf paliers, sans perte.
- Branche : `feature/224-carnivores-communs`.
- Rejouer les tests : `node --test test/common-types-224.test.js test/activity-trials-219.test.js`.

## Recette UX (captures relues : 320, 390, PC)
Critères U1 à U17 concernés tenus : actions visibles, boutons d'au moins 44 px, quatre langues sans texte coupé, aucun défilement horizontal, illustrations définitives (U13), animation d'éclosion courte de la fenêtre d'essai (U14), essai de moins d'une minute (U17). Aucun visuel provisoire restant.

Deux défauts existants, non corrigés ici :
- la notification de badges peut couvrir quelques secondes la fenêtre des œufs ;
- au clavier, dans tous les essais rapides, le focus reste sur ✕ après une attente : Entrée ferme alors la fenêtre.

![Fenêtre, carte et essai en 320 px](img/2026-12-28_ticket-224-ecrans-320.jpg)

## API IA
6 images (3 Diglings, 3 œufs), `gpt-image-2.5-sunburst`, un seul essai chacune : **0,47 USD** estimés. Provenance dans `art/creatures/<espèce>/provenance.json`.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-28-types-communs` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien à annoncer ni à archiver, livré dans la même session. Pas de point « nouveau » : aucun nouvel écran.
- Drapeaux : `hunt_trial` ajouté, TEST gratuit pour tous ; `creatures:progress` passe de 6 à 9 paliers.

## Décisions et suites
Aucune décision nécessaire. Suite prévue : #225.

## Stockage
**Nettoyage fin de ticket #224** : 1 élément(s) supprimé(s) (25.7 Mo) · libre 21.02 Go → 21.04 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-224-YHpU23 (25.7 Mo)
- supprimés aussi : worktree de release, worktree de retour arrière et copie de la base ; le worktree du ticket est retiré après l'intégration de ce rapport
