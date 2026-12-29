# Ticket #159 : Résonance des filons

Ticket : [#159, [P1][Épreuves] Résonance des filons](https://github.com/ReC82/Dig/issues/159)

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : `0dc3df3`.

Déjà livré : le jeu complet, six niveaux et un filon par jour → Cette session : un conseil quand tous les totaux sont bons mais qu'un lien manque.

## Mise à jour du 29/12/2026 : conseil « il reste un lien »

**Retour du propriétaire** : le visuel plaît, mais les six totaux verts du niveau 1 faisaient croire à une réussite, alors qu'un lien « = » reliait une énergie 2 et une énergie 1. La validation était juste ; l'écran n'expliquait pas ce qui manquait.

**Ce qui change**, dans tous les niveaux et le filon du jour, en cinq langues :

- Un cadre apparaît sous la grille : « Toutes les sommes sont correctes ! Il reste 1 lien à satisfaire : les deux cristaux reliés par « = » doivent avoir la même énergie. » Le texte s'adapte au lien « Σ2 ». S'il manque plusieurs liens, il en donne le nombre.
- Chaque lien manquant grossit, prend un contour blanc et un « ! ». Il est aussi annoncé aux lecteurs d'écran.
- Le conseil ne dit jamais quel cristal changer. Il disparaît dès qu'un total n'est plus bon ou que la grille est réussie.
- La grille ne bouge pas quand il apparaît. Au niveau 1, la phrase d'aide s'efface pendant ce temps.

Règles, récompenses, serveur et autres réactions : inchangés. Fichiers : `public/js/filons.js`, `public/css/challenges.css`.

**Vérifications**

- **Tests locaux** : profil STANDARD, 9 fichiers sur 344, 94/94 verts en 46 s (arbre `637a4c0f4716`). Preuve réutilisée sur `develop` et la release, au contenu identique. Un nouveau test parcourt toutes les grilles possibles du niveau 1 : le conseil apparaît exactement quand les totaux sont bons et la grille non résolue.
- **GitHub Actions**, suite complète : succès sur [la branche `b90b68e`](https://github.com/ReC82/Dig/actions/runs/52541780278) et [develop `0dc3df3`](https://github.com/ReC82/Dig/actions/runs/52541961800). [Main `0dc3df3`](https://github.com/ReC82/Dig/actions/runs/52542891116) : succès.
- **Navigateur** : 120 contrôles sur 120 (320 px FR, 390 px NL, PC EN, panel), dont le cas exact du retour. Un premier passage avait donné 90/91 : une attente fixe du scénario à deux appareils laissait s'ouvrir la fenêtre « partie ouverte ailleurs ». L'attente a été corrigée dans le test, pas dans le jeu.
- **Essai rapide (#219)** : inutile, aucune attente dans ce jeu.

**Déploiement** : 29/12/2026 à 15:36 (Bruxelles), `d7f537e` → `0dc3df3`. Sauvegarde vérifiée `~/backups/dig/dig-20261229-153611-pre-deploy-0dc3df3.sqlite`. Copie de la base : empreintes identiques avant et après démarrage. Les deux domaines répondent 200, `quick_check` = ok, aucune erreur au journal. Aucune migration. Comptes, parties, classements, saisons, ligues, clics, réussites et brouillons du jeu : aucune ligne modifiée par rapport à la sauvegarde. Retour arrière du code : `git -C /home/ubuntu/Dig reset --keep d7f537e`, puis redémarrage de `dig`.

**Recette UX** : U1, U2, U7 et U12 à U16 relus sur captures 320, 390 et PC. Actions visibles sans défilement, repère qui ne dépend pas de la couleur, animation courte supprimée si le mouvement réduit est demandé. Non testé sur téléphone réel.

**API IA** : aucun appel. **Changelog** : `2026-12-29-filons-conseil-lien` (correction, mineure). **Bientôt** : rien, le jeu est déjà actif. **Drapeaux** : inchangés.

**Test à faire (1 min)** : recharger → Dig → « Épreuves » → Résonance des filons → Niveau 1. Avec les six totaux verts et un lien manquant, le conseil s'affiche. Corriger alors le lien : « Filon stabilisé ! », puis 2 bois et 5 pierre dans l'inventaire.

**Reste** : la victoire et la récompense ne sont pas considérées comme validées tant que le propriétaire n'a pas confirmé cet essai. Aucune décision nécessaire. Classement MVP : Après lancement.

**Nettoyage** : supprimés, le dossier de session (49,8 Mo), le worktree du ticket (338,1 Mo), le worktree de release et la copie de la base. Serveurs de test arrêtés. Aucun échec.

# Première livraison (29/12/2026, `c8b240c`)

## Résultat

- **Accès** : bouton « Épreuves » sous le bloc, dans l'écran Dig, dès l'inscription.
- **Règle** : chaque cristal vaut 0, 1 ou 2. Les totaux des lignes et des colonnes doivent être atteints, et deux cristaux reliés sont soit égaux, soit de somme 2.
- **Jouer** : toucher un cristal change son énergie. Annuler, recommencer et indice gratuit sont disponibles ; aucun chrono, aucune énergie dépensée.
- **Reprendre** : la grille commencée est gardée sur le serveur et retrouvée sur un autre appareil.
- **Contenu** : deux niveaux 3 × 3, deux 4 × 4, deux 5 × 5, puis un filon du jour commun à tous, renouvelé à minuit (Bruxelles).
- **Page Épreuves** : elle ne montre que les jeux ouverts. Un futur jeu (#246, #245, #249) s'y ajoute par son identifiant.

## Exemples de grilles

Les solutions ne sont pas ici, car le dépôt est public. Elles sont dans le panel → 🧩 Épreuves.

**Niveau 1 (3 × 3)** : totaux des lignes 2, 6, 4 ; totaux des colonnes 4, 3, 5. Liens : ligne 2 colonne 1 et ligne 3 colonne 1 égaux ; ligne 3 colonnes 1 et 2 de somme 2.

**Niveau 3 (4 × 4)** : totaux des lignes 6, 1, 6, 2 ; totaux des colonnes 5, 5, 3, 2. Cristaux fixés à 1 : ligne 3 colonne 3, ligne 4 colonne 4. Liens : ligne 1 colonnes 1 et 2 égaux ; colonne 2 lignes 1 et 2 de somme 2 ; ligne 1 colonnes 3 et 4 de somme 2.

## Barème choisi, réglable

Panel → 🧩 Épreuves. Chaque récompense est donnée une seule fois ; rejouer ne rapporte rien.

| Grille | Récompense |
|---|---|
| Niveau 1 | 2 bois, 5 pierre |
| Niveau 2 | 3 bois, 2 herbes |
| Niveau 3 | 4 bois, 10 pierre, 2 herbes |
| Niveau 4 | 5 bois, 3 herbes |
| Niveau 5 | 6 bois, 3 herbes, 2 baies |
| Niveau 6 | 8 bois, 4 herbes, 1 rune commune |
| Filon du jour | 2 bois, 1 herbe |

Repère : une expédition de 30 min rapporte environ 2 bois et une à deux trouvailles. Le parcours entier vaut environ douze expéditions, le filon du jour environ une. Aucune pièce, aucun point de classement. Si aucune rune commune n'est disponible, l'écran annonce et donne 5 bois de plus.

## Équité et données

- Le serveur vérifie la grille et paie. La solution n'est jamais envoyée au navigateur ; l'indice donne une aide à la fois.
- Tables ajoutées seulement (`filon_*`). Aucune table existante modifiée.
- Les grilles sont originales, tirées par un générateur maison. Chacune a une solution unique, atteignable sans deviner.

## Vérifications

**Tests locaux** : profil CRITIQUE, 343/343 fichiers, 2694/2694 tests verts en 17 min 22 s (arbre `4207a93f277a`). Preuve réutilisée sur `develop` et sur la release, au contenu identique. Une première suite a été arrêtée sur un échec réel : la rubrique Épreuves du panel n'avait pas son aide « À quoi sert cet écran ? ». L'aide a été ajoutée.

**GitHub Actions** : succès sur le code livré. [Branche `c9100b6`](https://github.com/ReC82/Dig/actions/runs/52530796698), [develop `c8b240c`](https://github.com/ReC82/Dig/actions/runs/52533849115), [main `c8b240c`](https://github.com/ReC82/Dig/actions/runs/52534262025).

**Version servie** : `1.0.0+c8b240c`

- **Vérifié automatiquement** (`test/filons-159.test.js`, 13 tests) : solution unique des grilles, paiement unique, double envoi, grille fausse refusée, brouillon, filon du jour, drapeau coupé.
- **Générateur** : 750 grilles sur 750 valides, 67 ms au plus.
- **Navigateur** (`test/e2e/filons-159.e2e.js`) : 75 contrôles réussis en 320 px FR, 390 px NL, PC EN au clavier et panel.
- **Essai rapide (#219)** : inutile, rien n'attend dans ce jeu. Le niveau 1 se joue tout de suite.
- **À observer à l'usage** : difficulté ressentie des 5 × 5 et intérêt du filon du jour.

## Déploiement

- Déployé le 29/12/2026 à 14:48 (Bruxelles) : `49f25d4` → `c8b240c`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261229-144825-pre-deploy-c8b240c.sqlite`.
- Copie de la base de production : deux démarrages corrects, `quick_check` = ok.
- Production après déploiement : 329 tables sur 335 identiques, dont comptes, sauvegardes de partie, saisons, ligues et clics. Les 6 autres sont des réglages, annonces et journaux de démarrage. `quick_check` = ok, les deux domaines répondent 200, aucune erreur au journal.
- Le jeu n'a pas été rejoué avec un compte en production : le parcours complet a été joué dans le navigateur sur le serveur de test.

Retour arrière : panel → 🧪 Avant-premières → `filons` sur OFF. Le bouton disparaît, les réussites et brouillons restent. Pour le code : `git -C /home/ubuntu/Dig reset --keep 49f25d4`, puis redémarrage de `dig`. La base n'est jamais restaurée.

## Recette UX

- Captures relues : 320 px FR, 390 px NL, PC EN, panel.
- U1 à U12 tenus : grille et actions visibles sans défilement, aucun débordement, règles derrière ⓘ, zones tactiles d'au moins 44 px, jeu au clavier.
- U13 tenu : trois états de cristal et une illustration créés, aucun emoji comme rendu final dans le jeu.
- U14 tenu : retour dans le cristal touché et à la réussite, supprimé si le mouvement réduit est demandé.
- U15 et U16 tenus : aucune étiquette de bêta, aucune liste à défilement horizontal. U17 sans objet : aucune attente.

## API IA

4 appels `gpt-image-2.5-flare`, 0 échec, un seul essai par image, environ 0,28 USD. Outil : `tools/challenges/generate-filon.js`. Sources et provenance : `art/challenges/filons/`.

## Annonces

- Changelog : `2026-12-29-resonance-des-filons` (nouveauté, majeure).
- Onglet Bientôt : rien ajouté, le jeu est livré actif dans la même session.
- Point « nouveau » : bouton Épreuves, à partir de 15 blocs cassés.
- Drapeau : `filons` absent → public. Audit avant : 0 restreinte, 0 à examiner. Audit après : `filons` en bêta réelle pour tous, 0 restreinte, 0 à examiner.

## Test à faire dans le jeu

Environ 2 min : recharger → Dig → « Épreuves » → Résonance des filons → Niveau 1 → « Niveau suivant », puis le filon du jour. Attendu : la récompense arrive dans l'inventaire une seule fois.

## Reste

- Rien à décider. Classement MVP : Après lancement.
- Pas d'accès depuis le Village : le bouton de l'écran Dig suffit pour l'instant.

## Nettoyage

Supprimés en fin de session : dossier de session (9,4 Mo), base de test (9,0 Mo), worktree du ticket, petits fichiers temporaires. Worktree de release et copie de la base déjà retirés. Aucun échec.
