# #291 — Tracer le Z directement sur le bloc

Ticket : [#291 — [P1][UX Minage/Magie] Tracer directement le Z sur le bloc sans ouvrir le mana](https://github.com/ReC82/Dig/issues/291)

**EN LIGNE — BÊTA RÉELLE pour ton seul compte** (prototype réservé, comme demandé), **EN LIGNE — TEST GRATUIT (tous)** pour l'essai. Version servie : `1.0.0+dc7281d`, 31/12/2026. En attente de ta recette.

Déjà livré : mana fabriqué et sort tracé dans une fenêtre (#263) → Cette session : le Z se trace directement sur le bloc.

![Indication unique, trait pendant le geste, geste non reconnu](ticket-291/z-sur-le-bloc.jpg)

## 1. À essayer dans le vrai jeu (1 min, 5 mana)

1. Recharge https://dig.lodygames.com et va sur l'écran **Dig**. Il te restait 5 mana à 17:45, soit un sort.
2. Sur un bloc ordinaire (pierre, grès, charbon…), **trace un grand Z d'un seul geste**, sans toucher l'icône de mana.
3. Tu dois voir le trait bleu, l'éclair, les dégâts (460 avec ta pioche actuelle), −5 mana et 45 s de recharge.
4. Mine ensuite normalement, vite et à deux pouces : aucun sort ne doit partir et aucun message ne doit s'afficher.

Pour refaire du mana : Village → Atelier des arcanes → « Fabriquer » (500 pièces, 3 charbon, 1 minerai de fer, 15 min).

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → Magie du mineur. Le Z s'y trace aussi sur le bloc prêté.

## 2. Avant et après

| | Avant | Maintenant |
|---|---|---|
| Lancer le sort | toucher l'icône, attendre la fenêtre, tracer | tracer sur le bloc |
| Sort impossible | expliqué dans la fenêtre | une phrase de 2,4 s au bas du bloc, qui ne gêne pas les coups |
| Icône de mana | passage obligé | compteur, règles et tracé en 4 points (doigt ou clavier) |
| Coût, dégâts, recharge, protections | 5 mana, 20 frappes, 25 % des PV au plus, 45 s | inchangés |

- **Premier contact au doigt** : il reste un coup de pioche, comme aujourd'hui. L'attendre aurait retardé toutes les tapes. Un Z au doigt = 1 coup + le sort ; à la souris = le sort seul.
- **Ne lance rien** : tapes rapides, maintien, glissé, second doigt, geste repris par le téléphone, bloc ou écran changé pendant le tracé, fenêtre ouverte par-dessus.
- **Expliqué sans débit** : mana insuffisant, recharge, bloc protégé ou déjà touché, sort non appris, geste non reconnu.
- **Indication** : le modèle du Z et « Trace un Z directement sur le bloc », une seule fois. L'aide de l'icône le rappelle.
- **Autres joueurs** : rien ne change sur leur bloc.

## 3. Le sort est-il assez fort ?

Tes deux sorts réels du 31/12 ont fait 460 dégâts chacun :

| Bloc | PV max | Part retirée |
|---|---|---|
| Grès, 895 m | 5 360 | 8,6 % |
| Pierre, 935 m | 5 598 | 8,2 % |

Cela remplace 20 coups sur environ 240. **C'est peu**, et le plafond de 25 % n'est jamais atteint à cette profondeur. Je n'ai rien changé, comme demandé. Si tu veux le renforcer après essai :
panel → Mon village → Alchimie → « Magie du mineur » → « Frappes par sort ». 40 frappes donneraient environ 17 % du bloc, 60 environ 25 %.

## 4. Contrôles

- **Tests locaux** : profil STANDARD, 368 fichiers sur 400, 3019/3019 verts en 23 min 13 s (arbre `7ace16ec7df8`) ; preuve réutilisée pour `develop` et la mise en ligne. 9 tests nouveaux.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/53004900142) (suite complète), [`develop`](https://github.com/ReC82/Dig/actions/runs/53008358282) et [`main`](https://github.com/ReC82/Dig/actions/runs/53008639029).
- **Navigateur réel** (320, 390, 430 px et PC ; doigt, souris, clavier) : 46 contrôles sur 46. Le parcours #263 passe aussi en entier. Le stylet est couvert par les tests automatiques, pas en navigateur.
- **Réseau** : réponse perdue = un seul débit ; réseau coupé = aucun débit, le minage continue ; réponse trop lente = les coups reviennent après 6 s et le sort payé est quand même porté.
- **Délai entre le lâcher et les dégâts** : 71 à 126 ms, sur un serveur local. Sur téléphone, ajoute le temps du réseau ; les coups sont suspendus pendant cette attente.
- **Reconnaissance, gestes simulés** (1 000 par famille, à la taille du bloc) :

| Geste | Pris pour un Z | Message « non reconnu » |
|---|---|---|
| Z soigné, rapide, tremblé, à l'envers, éclair | 100 % | 0 % |
| Trait, diagonale, défilement, aller-retour, tape qui glisse, petit Z | 0 % | 0 % |
| N, S, carré, rond, V | 0 % | 55 à 100 % |
| Gribouillis au hasard | 0,5 % | 77 % |

Ces gestes sont calculés, pas faits par de vrais doigts : **le taux réel se jugera sur ton téléphone**.

## 5. Mise en ligne et retour arrière

- **En ligne** à 18:29 : `develop` = `main` = servi (`dc7281d`) sur les deux adresses. Sauvegarde vérifiée : `dig-20261231-182929-pre-deploy-dc7281d.sqlite`.
- **Données** : comptes, parties, classements et mana identiques avant et après, aussi lors de l'essai sur une copie de la base. Page réelle chargée à 390 et 1280 px sans erreur, sans connexion à ton compte.
- **Retour arrière** : code `f38197f`.

- **Arrêt immédiat** : panel → Avant-premières → `mining_magic` → OFF. Mana et atelier sont conservés.
- **Règles** : aucune table, migration ni règle serveur modifiée. Drapeaux inchangés (`mining_magic` privé, `magic_trial` test).

## 6. Choix faits seul

- Zone de tracé : le bloc plus 30 % autour, pour un doigt qui dépasse. Plus loin, le tracé est abandonné.
- Taille minimale : 36 % du bloc en largeur et en hauteur, pour ne jamais confondre une tape avec un symbole.
- Un trait ou une diagonale ne déclenche aucun message, sinon miner vite deviendrait bavard.
- Nouveaux symboles : une ligne à ajouter dans la liste des symboles. Aucun nouveau sort ici.

## 7. Limites

- Pas essayé sur un vrai téléphone ni avec un vrai stylet.
- À 320 px de large, l'icône de mana recouvre en partie le bouton « Épreuves ». Cela existait déjà et ne touche que ton compte ; à corriger avant toute ouverture à tous (#263).

## 8. Rapport obligatoire

- **Changelog joueur** : aucune entrée, le tracé réel est réservé à ton compte et l'essai public est déjà annoncé. **Bientôt** : l'annonce « La magie du mineur » reste en place.
- **API IA** : aucun appel IA. **Recette UX** : U1, U2, U4 à U9, U13 à U16 tenus aux trois largeurs, sauf le recouvrement à 320 px ci-dessus.
- **Nettoyage #138** : dossier de session (27,4 Mo) et base de test (956 Ko) supprimés, worktree de mise en ligne retiré, worktree du ticket retiré après intégration, 0 échec.
- **Décisions** : aucune décision nécessaire. Classement : après lancement.
- **Fichiers** : `public/js/blockDraw.js` (nouveau), `magic.js`, `main.js`, `spellGesture.js`, `magic.css` ; tests `test/magic-direct-291.test.js`, `test/e2e/magic-direct-291.e2e.js`, `tools/magic/gesture-bench-291.js`.
