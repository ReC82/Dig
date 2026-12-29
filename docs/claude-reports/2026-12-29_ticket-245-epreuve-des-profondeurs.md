# Ticket #245 : Épreuve des profondeurs (Survie)

Ticket : [#245, [P1][Diglings/PvE] Épreuve des profondeurs — mode Survie par vagues](https://github.com/ReC82/Dig/issues/245)

**EN LIGNE — BÊTA RÉELLE (tous)** pour le mode, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai. SHA servi : `5afd7b8`.

Déjà livré : le moteur de combat des grottes (#184), les compétences apprises (#232), les Épreuves (#159) → Cette session : le mode Survie, son essai d'une minute et son réglage dans le panel.

## Ce que le joueur peut faire

- **Entrer** : Collection → Diglings → « Survie », ou la page Épreuves. Il faut un Digling éclos et reposé.
- **Combattre** : les adversaires arrivent un par un, sans attente, de plus en plus forts. Un gardien arrive toutes les 5 vagues.
- **Tenir** : points de vie, recharge et usages de la compétence passent d'une vague à l'autre.
- **Choisir** : toutes les 3 vagues, un soin de 10 % ou un bouclier de 12 % des PV, qui ne dure que la vague suivante.
- **Prévoir** : entre deux vagues, l'écran montre le prochain adversaire, sa force et sa difficulté pour ce Digling (de Facile à Redoutable).
- **Arrêter ou reprendre** : « Terminer l'épreuve » garde les récompenses. Fermer le jeu suspend l'épreuve, qui reprend au même tour, sans limite de temps.
- **Finir** : bilan, record, récompenses, « Rejouer » et « Retour ». Le Digling n'est jamais perdu.

Les adversaires sont trois espèces publiques et celles que le joueur a déjà fait éclore. Aucune espèce cachée n'est dévoilée.

## Barème choisi, réglable

Panel → 🧩 Épreuves → « Épreuve des profondeurs ». Chaque changement crée une version et ne touche pas les épreuves en cours.

| Vague atteinte | XP | Ressources | Fréquence |
|---|---|---|---|
| 3 | 2 | 2 bois | 1 fois par jour et par compte |
| 5 | 3 | 2 herbes, 1 baie | idem |
| 10 | 4 | 3 bois, 2 roseaux | idem |
| 15 | 5 | 2 viandes, 3 herbes | idem |
| 20 | 6 | 1 cuir, 1 croc | idem |

| Première victoire | Sceau | Rareté |
|---|---|---|
| Vague 5 | Frappe fissurante | commun |
| Vague 10 | Voile minéral | peu commun |
| Vague 20 | Second souffle | rare |

- **Énergie** : 15, débitée une seule fois au départ.
- **Raison** : une expédition ordinaire donne 5 XP et une victoire de grotte 10 XP. Atteindre la vague 10 donne 9 XP par jour, moins que deux expéditions.
- **Jour** : change à minuit, heure de Bruxelles. L'épreuve compte pour le jour où elle se termine.
- **Rien d'autre** : ni pièce, ni gemme, ni fragment, ni œuf, ni classement.
- **Adversaire, vague 1** : 30 PV, attaque 6, défense 6. À chaque vague : +3,5 PV, +0,5 attaque, +0,4 défense, +0,8 bouclier. Gardien : PV × 1,35 et attaque × 1,1.
- **Niveau du Digling** : +3 % de PV et d'attaque par niveau, dans ce mode seulement.

## Simulations

`node tools/balance/survival-245-sim.js`, toutes les espèces du catalogue. Vagues gagnées, minimum – médiane – maximum :

| Digling | Attaquer sans réfléchir | Lire les intentions | Meilleur jeu avec le meilleur sceau |
|---|---|---|---|
| Niveau 1, commun | 4 – 4 – 5 | 5 – 6 – 9 | 7 – 9 – 11 |
| Niveau 1, légendaire | 5 – 8 – 10 | 7 – 11 – 13 | 10 – 13 – 14 |
| Niveau 5, commun | 4 – 5 – 8 | 5 – 7 – 10 | 9 – 10 – 12 |
| Niveau 5, épique | 5 – 9 – 10 | 8 – 13 – 16 | 11 – 15 – 18 |
| Niveau 10, commun | 4 – 6 – 9 | 6 – 10 – 11 | 10 – 13 – 14 |
| Niveau 10, épique | 7 – 11 – 14 | 10 – 13 – 17 | 13 – 16 – 22 |

- Le premier palier est accessible à tous les Diglings du catalogue, même au niveau 1.
- La vague 20 demande aujourd'hui un Digling épique ou légendaire de niveau 10, très bien joué : c'est un objectif long, pas une routine.
- Une épreuve dure de 20 à 40 tours.

## Vérifié automatiquement

- **Tests** : profil CRITIQUE, 345 fichiers sur 345, 2714 tests sur 2714 verts en 17 min 13 s (arbre `2bff4b63a777`). Preuve réutilisée sur `develop` et la release, au contenu identique.
- **GitHub Actions** : succès sur [la branche `1512c28`](https://github.com/ReC82/Dig/actions/runs/52547607923), [develop `5afd7b8`](https://github.com/ReC82/Dig/actions/runs/52551170972) et [main `5afd7b8`](https://github.com/ReC82/Dig/actions/runs/52551641494).
- **Version servie** : `1.0.0+5afd7b8` sur les deux domaines (réponse 200).
- **Navigateur** (serveur de test, 320 FR, 390 NL, PC EN au clavier, panel) : 102 contrôles sur 102 sur le code livré, essai et épreuve réelle joués.
- **Contrôles du nouveau fichier de tests** : énergie débitée une fois, double clic, tour périmé, second appareil, reprise un jour plus tard, défaite, arrêt, Digling occupé (expédition, grotte), changement de jour à Bruxelles, premières victoires uniques, panne pendant le versement (rien n'est écrit), grottes inchangées, pièces et gemmes inchangées.
- **Défauts trouvés et corrigés avant livraison** : l'essai gratuit ne s'ouvrait pas à l'écran ; une épreuve pouvait démarrer sans adversaire si aucune illustration d'espèce n'était disponible.

## Recette accélérée (#219)

- **Chemin** : Collection → Diglings → Survie → « Essayer gratuitement (1 min) » → Commencer.
- **Durée** : 30 s jouée par la session en automatique (18 tours, 2 choix) ; compter 1 à 2 min à la main.
- **Attendu** : 5 vagues environ, deux choix soin ou bouclier, une défaite, un record et une récompense simulée, puis « Rejouer ».
- **Isolé** : Digling prêté, aucune énergie, ressource, XP ni sceau réels. La base entière est comparée avant et après, pour un compte ordinaire et pour `lody`.
- **Limites** : vagues plus dures que dans le vrai mode, choix toutes les 2 vagues et gardien toutes les 3.

## Réel à observer à l'usage, sans bloquer

Vagues atteintes par les vrais joueurs (tableau du panel), intérêt des paliers 15 et 20, confort sur un vrai téléphone.

## Recette UX

- **Tenus sur captures 320, 390 et PC** : bouton « Commencer » et « Terminer l'épreuve » visibles sans défiler, aucun débordement ni défilement horizontal, règles repliées, touches d'au moins 44 px, bouton Retour, clavier, difficulté écrite en toutes lettres en plus de la couleur. U13 et U14 : décor illustré, animations du combat existantes.
- **Phrase d'essai** : une fois à l'entrée. Aucun mot de bêta dans l'écran.
- **Non testé** : téléphone réel, lecteur d'écran réel.

## API IA

Un appel image (`gpt-image-2.5-sunburst`, environ 0,06 USD) : le décor de l'arène. Les autres visuels sont réutilisés. Aucune image provisoire.

## Livraison

- **Mise en ligne** : 29/12/2026 à 16:23 (Bruxelles), `0dc3df3` → `5afd7b8`. Sauvegarde vérifiée : `~/backups/dig/dig-20261229-162319-pre-deploy-5afd7b8.sqlite`.
- **Copie de la base** : empreintes de neuf tables (comptes, sauvegardes, saisons, classements, Diglings, inventaire, sceaux…) identiques avant et après démarrage.
- **Production** : nombre de lignes identique sur neuf tables, `quick_check` = ok, aucune erreur dans le journal.

- **Changelog joueur** : `2026-12-29-epreuve-des-profondeurs` (nouveauté, majeure). **Bientôt** : aucune annonce, le mode est ouvert dès la livraison.
- **Drapeaux** : `survival` et `survival_trial`, absents → bêta réelle et test gratuit.
- **Retour arrière** : mettre `survival` sur OFF dans le panel. Les Diglings engagés sont libérés ; épreuve, record et paliers sont conservés.

## Décisions prises seul

- Le bonus de +3 % par niveau est propre à la Survie, car le niveau ne change pas encore les combats. À revoir avec #254.
- Un seul Digling par épreuve et une seule épreuve à la fois par compte.
- Les paliers sont comptés par compte, pas par Digling : changer de Digling ne les redonne pas.
- Si les sceaux sont fermés au moment d'une première victoire, le sceau reste dû et est versé une seule fois à l'épreuve suivante.
- L'épreuve s'arrête à la vague 100, borne technique jamais atteinte dans les simulations.

**Pour la suite** : #249 peut réutiliser l'entrée du mode ; #254 et #255 peuvent changer le moteur sans modifier les records ni les épreuves en cours.

**Questions au propriétaire** : aucune. **Classement** : Après lancement.

## Nettoyage

Supprimés : dossier de session, worktree du ticket, worktree de release et copie de la base. Serveurs de test arrêtés. Bilan de l'outil :

**Nettoyage fin de ticket #245** : 2 élément(s) supprimé(s) (366.3 Mo) · libre 20.12 Go → 20.47 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-245-sGtg7r (26.4 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-245 (339.8 Mo)
