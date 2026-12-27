# Ticket #205 — [P2][Diglings] Expéditions de 30 min, bois garanti et butins de construction

https://github.com/ReC82/Dig/issues/205 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `1e2f147`. En attente de ta recette. Classement : après lancement.

Déjà livré : des expéditions de 2 h, avec du bois en Lisière seulement et des trouvailles selon le régime → Cette session : 30 min partout, bois garanti dans tous les lieux (Niviko compris) et un matériau de construction par sortie.

### Test à faire en jeu (30 min d'attente)
1. Collection → **Diglings** → ton Mousselin. Chaque lieu affiche « Partir · 30 min · ⚡10 », « Bois 2–4 » et « Pierre ou Granite 1–2 » (Lisière) ou « Argile ou Grès 1–2 » (Rives du lac).
2. Pars. La stamina baisse de 10.
3. Reviens 30 min plus tard, même après avoir fermé le jeu, et récupère : bois, **un seul** matériau de construction, 1 ou 2 trouvailles, parfois une graine. Le tout est dans l'inventaire.
4. Niviko : toujours 15 min, ⚡30 et 2 sorties par jour, avec 1 ou 2 bois en plus de sa glace ou de son éclat.

![Lieux, Niviko et butin à 390](img/ticket-205-expeditions-390.webp)
![320, 320 néerlandais, butin 320](img/ticket-205-expeditions-320.webp)

## Barème : avant → maintenant

| Par sortie ordinaire | Avant (2 h) | Maintenant (30 min) |
|---|---|---|
| Durée | 120 min | **30 min** |
| Stamina | 40 | **10** (récupération +20/h inchangée) |
| Bois | 4–8, Lisière seulement | **2–4, dans tous les lieux** |
| Matériau de construction | aucun | **1 seul type, 1–2** : pierre ou granite (Lisière), argile ou grès (lac) |
| Trouvailles du régime | 3 | **1 à 2** |
| Graine (régimes concernés) | 25 % | **6,25 %** |

Niviko : 15 min, ⚡30, 2 par jour et 1 ressource d'hiver, inchangés ; **+1–2 bois**, aucun matériau de mine.

### Simulation par jour (Mousselin, 60 jours, lieux alternés)

| Rythme | Diglings | Sorties | Bois | Construction | Trouvailles | Graines |
|---|---|---|---|---|---|---|
| 3 visites | 1 | 3 → 3 | 8,7 → 8,7 | 0 → 4,4 | 12,7 → 6,2 | 0,7 → 0,2 |
| 6 visites | 1 | 5 → 6 | 15 → 18 | 0 → 9 | 21 → 12,5 | 1,6 → 0,4 |
| 6 visites | 3 | 15 → 18 | 45 → 54 | 0 → 27 | 64 → 39 | 3,6 → 1,1 |
| Soirée 19–22 h, en continu | 1 | 2 → 7 | 6 → 21 | 0 → 11 | 8 → 14,5 | 0,4 → 0,5 |
| 8–23 h, en continu | 1 | 5 → 20 | 15,5 → 60 | 0 → 30 | 22 → 43 | 1,3 → 1,0 |
| 8–23 h, en continu | 3 | 15 → 60 | 46 → 181 | 0 → 89 | 64 → 128 | 3,6 → 4,1 |
| Maximum théorique, 24 h/24 | 1 | 6 → 24 | 18 → 72 | 0 → 37 | 26 → 52 | 1,5 → 1,4 |

- **Pas de blocage** : une extension (#199) demande 2 à 5 planches, soit 4 à 10 bois : environ un jour à 3 visites. Une pleine stamina permet 10 sorties d'affilée, puis 30 min de repos par sortie.
- **Pas d'excès** : une extension demande aussi 20 à 40 pierres, et la pierre d'une sortie sort une fois sur deux en Lisière. Le minage reste la source principale.
- **À surveiller** : un joueur qui passe 3 fois par jour trouve environ trois fois moins de graines qu'avant (une tous les 4 à 5 jours au lieu de 2 sur 3 jours). C'est la conséquence des 6,25 % demandés, gardés tels quels. Pour les cultures, 10 ou 12 % compenserait ; c'est un seul champ du panel.

### Changer ces valeurs
Panel → Diglings → exploration → « Régimes et butins naturels » → « Expéditions publiques » : bois, bois de Niviko, chance et table des matériaux, trouvailles min./max., graine à deux décimales. Durée et stamina : champs « Public » juste au-dessus. Le bois ne peut pas descendre sous 1. Seuls pierre, grès, argile et granite sont acceptés comme matériaux ; la case « Un matériau de construction par sortie » les coupe en urgence.

## Ce qui a changé
- `server/creatureExplore.js` : récolte réelle, liste fermée des matériaux, décision `issue205-harvest-30min-2026-12-27` appliquée une seule fois. Elle impose la durée, et ne change stamina, trouvailles et graines que s'ils avaient encore leur valeur livrée. Elle n'ouvre ni ne ferme rien.
- `server/creatureForage.js` : nombre de trouvailles variable, chance au centième.
- `server/creatures.js` : Niviko compte comme source de bois pour les planches des extensions.
- `public/js/creatures.js`, `public/css/creatures.css` : cartes de lieux, butin et dernier butin avec les icônes de l'inventaire.
- Panel, audit des drapeaux, changelog joueur, tests.

**Sorties déjà parties** : durée, coût et butin figés au départ, donc inchangés. **Essai isolé** (Opalisse), aventures, grottes : inchangés. Chaque départ enregistre sa version de barème.

**Pour #213 et #214** : `applyYield(butin, sources)` attend des sources nommées (« niveau », « sacoche ») en pourcentage. Elles s'additionnent avant un seul arrondi, côté serveur, et sont figées au départ. Aucune source n'est active.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 311/311 fichiers, 2 380/2 380 verts en 15 min 12 s (arbre `8271a950285c`). Preuve réutilisée pour `develop` et la release, de contenu identique.
- **GitHub Actions** : branche verte, https://github.com/ReC82/Dig/actions/runs/52167203303. Un premier run était rouge (52165998394) : un test figeait la liste des décisions du module sans la nouvelle. Test complété, aucun changement de code. Run de `develop` (SHA livré) vert : https://github.com/ReC82/Dig/actions/runs/52169065698.
- **Nouveau test** `test/expeditions-30min-205.test.js` (8 cas) : décision unique, réglages du panel gardés, sortie de 2 h en cours intacte, tous les lieux et régimes, stamina, F5, crédit unique, Niviko, essai isolé, liste fermée, contrat de rendement. `test/crops-opening-171.test.js` : tirage simulé adapté à la chance au centième.
- **Navigateur** (`test/e2e/expeditions-30min-205.e2e.js`) : 27/27 à 320, 390 et PC, en français, anglais, néerlandais et espagnol.
- **Non vérifié** : une vraie attente de 30 min en production avec un compte joueur ; c'est l'essai proposé. Les retours sont testés en avançant l'horloge.

## Déploiement
- SHA déployé `1e2f147` (avant : `a3dd61a`), le 27/12/2026 à 21:48 (Bruxelles). Sauvegarde vérifiée : `dig-20261227-214811-pre-deploy-1e2f147.sqlite`.
- Copie de la base : 13 tables joueurs identiques avant et après démarrage, `quick_check` ok. En production, empreintes identiques à celles d'avant déploiement ; aucune sortie n'était en cours. Les deux domaines répondent 200 avec `1.0.0+1e2f147`.
- Drapeaux : aucun ouvert ni fermé. Expéditions de récolte : 120 min, ⚡40 → 30 min, ⚡10.
- **Retour arrière** : préférer le panel. Un retour du code à `a3dd61a` garderait 30 min et ⚡10, mais rendrait 4–8 bois en Lisière et ne créditerait pas le matériau de construction des sorties déjà parties.

## Recette UX
U1, U2, U15, U16 tenus : durée et stamina sur le bouton, aucun défilement horizontal (contrôlé à 320, 390 et PC), règles repliées. U13 : icônes de l'inventaire, aucun emoji dans les cartes de lieux et de butin (le message bref de récupération garde les siens). U14 : apparition animée du butin conservée, `prefers-reduced-motion` respecté. Le bouton passe sous le texte sur PC, « 30 min · ⚡10 » étant trop serré à côté. Non tenu : à 320, un lieu occupe presque tout l'écran quand son régime a 4 trouvailles possibles.

## API IA
Aucun appel IA : bois, pierre, grès, argile et granite ont déjà leurs images.

## Changelog et Bientôt
Entrée `2026-12-27-expeditions-30-minutes`. Pas d'annonce Bientôt : livré actif directement.

## Choix faits seul
- Pierre et granite en Lisière, argile et grès au lac : les deux lieux restent utiles.
- Chance de matériau à 100 % : la pierre est rare pour les constructions (#204).
- L'essai isolé garde ses anciennes quantités, pour ne pas toucher aux essais.

## Décisions demandées au propriétaire
Aucune décision nécessaire. La chance de graine peut être relevée si les cultures manquent de semences.

## Reste à faire
Rien sur ce ticket. Niveaux (#214) et sacoches (#213) brancheront le rendement.

## Nettoyage
**Nettoyage fin de ticket #205** : 2 élément(s) supprimé(s) (300.6 Mo) · libre 21.85 Go → 22.14 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-205-7Nip9g (12.4 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-205 (288.3 Mo)
