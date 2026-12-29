# Ticket #246 : Tour des mineurs

Ticket : [#246, [P1][Épreuves] Tour des mineurs — défis solo chronométrés et paliers personnels](https://github.com/ReC82/Dig/issues/246)

**EN LIGNE — BÊTA RÉELLE (tous)** pour la Tour, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai. SHA servi : `84fa5dd`. En attente de recette du correctif.

Déjà livré : la Tour, six étages, le défi du jour et les récompenses → Cette session : la partie s'arrête net à l'objectif et le record devient le meilleur temps.

## Correctif du 29/12/2026 : arrêt à l'objectif

Demande du propriétaire ([commentaire](https://github.com/ReC82/Dig/issues/246#issuecomment-8191767903)) : à l'étage 4, le compteur montait à 173 / 160. Le jeu général est accepté.

### Ce qui change

- **Arrêt immédiat** : la 160e frappe valide ferme la partie. Le compteur reste à 160 / 160, le temps se fige, la cible s'éteint et le bouton « Abandonner » disparaît. Les appuis suivants n'ont ni effet ni animation.
- **Résultat** : il part seul au serveur, sans bouton « Valider ». L'écran affiche « Étage 4 réussi ! », 160 / 160, le temps utilisé, puis « Étage suivant » et « Rejouer ».
- **Serveur** : il recompte les frappes et s'arrête lui aussi à la première qui atteint l'objectif. Un surplus envoyé par une ancienne page est ignoré. Si des frappes ne sont pas valides, le score corrigé s'affiche et l'étage n'est pas gagné.
- **Record** : c'est le meilleur temps pour atteindre l'objectif. Un étage jamais réussi montre la meilleure tentative, par exemple 120 / 160.
- **Défi du jour et essai gratuit** : même règle.
- **Panel** : la cadence moyenne d'une réussite se calcule sur le temps joué.

### Anciens records

Le temps pour atteindre l'objectif était déjà mesuré par le serveur : il devient le record, rien n'est inventé. Exemple : 173 frappes à l'étage 4 devient « 30,3 s ». Les anciens nombres de frappes restent en base mais ne s'affichent plus. Étages réussis et récompenses inchangés.

### Vérifié automatiquement

- **Tests locaux** : profil STANDARD, 189 fichiers sur 347, 1580 tests sur 1580 verts en 13 min 08 s (arbre `42a801880094`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : succès avec la suite complète sur [la branche `e8dc954`](https://github.com/ReC82/Dig/actions/runs/52567724327) ; succès sur [develop `84fa5dd`](https://github.com/ReC82/Dig/actions/runs/52570177997) et [main `84fa5dd`](https://github.com/ReC82/Dig/actions/runs/52570596702).
- **Version servie** : `1.0.0+84fa5dd` sur les deux domaines (réponse 200).
- **Tests ajoutés (2) et adaptés** : 160 exactement avec 0, 13 ou 40 frappes de plus, 160 envoyées dont une non valide, fin du temps sans l'objectif, envoi trop tôt, anciens records.
- **Navigateur** (serveur de test, 320 FR, 390 NL, PC EN) : une rafale de 7 appuis à une frappe de l'objectif s'arrête à 15 / 15 (essai) et à 30 / 30 (vraie partie), avec un seul envoi. Rechargement, second appareil, coupure du réseau et récompense unique contrôlés aussi.
- **Un échec au premier passage** : 79 contrôles sur 80. Le parcours réel à 320 px a été interrompu par le script de test, qui changeait de page pendant un retour d'historique. Script corrigé, parcours rejoué : 21 sur 21. Le jeu n'était pas en cause.

### Recette accélérée (#219)

- **Chemin** : recharger → Dig → Épreuves → Tour des mineurs → « Essayer gratuitement (1 min) » → continuer à frapper après l'objectif.
- **Durée** : 34 à 35 s, jouée par la session.
- **Attendu** : arrêt net à 15 / 15, temps figé, « Étage 1 réussi ! », temps utilisé, « Étage suivant ».
- **Isolé** : aucune ressource ni record réels. **Limite** : objectifs plus courts que dans la vraie Tour.
- **À observer à l'usage, sans bloquer** : confort sur un vrai téléphone, non testé.

### Recette UX

Tenus sur captures 320, 390 et PC : aucun débordement, cible et résultat visibles sans défiler, aucun mot de bêta, mouvements réduits respectés. Boutons du résultat inactifs 0,8 s, pour qu'un doigt encore en train de frapper ne lance rien.

### Livraison

- **Mise en ligne** : 29/12/2026 à 18:04 (Bruxelles), `e83512c` → `84fa5dd`. Sauvegarde vérifiée : `~/backups/dig/dig-20261229-180437-pre-deploy-84fa5dd.sqlite`.
- **Base** : une colonne ajoutée (`tower_records.last_ms`, temps du dernier essai). Sur une copie de la production, onze tables identiques avant et après démarrage. En production : mêmes nombres de lignes, `quick_check` = ok, aucune erreur au journal.
- **Retour arrière** : revenir à `e83512c`. L'ancien code ignore la colonne ajoutée.
- **Changelog joueur** : `2026-12-29-tour-arret-objectif` (correction). **Bientôt** : aucune annonce, la Tour est déjà ouverte. **Drapeaux** : inchangés. **API IA** : aucun appel.

### Décisions prises seul

- Envoi automatique au lieu d'un bouton « Valider » : la partie étant finie, il n'y a rien à confirmer.
- Un échec n'affiche plus jamais « Nouveau record ».

**Suite** : la partie gratuite quotidienne puis les parties en gemmes relèvent de #260, non commencé ici. **Questions au propriétaire** : aucune. **Classement** : Après lancement.

### Nettoyage

Serveur de test arrêté, copie de la base supprimée.

**Nettoyage fin de ticket #246** : 4 élément(s) supprimé(s) (699.0 Mo) · libre 19.71 Go → 20.39 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-246-2nOGCo (8.7 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-246/server/data/e2e-246.sqlite (9.1 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-84fa5dd (340.6 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-246 (340.7 Mo)

---

# Première livraison (29/12/2026, `84f10f7`)

La règle « continuer pour son record » décrite ci-dessous est remplacée par le correctif.

## Ce que le joueur peut faire

- **Entrer** : Dig → Épreuves → « Tour des mineurs », ou le bouton « Défi solo » de l'écran des duels. Ouvert à tout inscrit, sans prérequis.
- **Choisir un étage** : six étages, du plus simple au plus dur. Réussir un étage ouvre le suivant.
- **Jouer** : compte à rebours 3-2-1, puis frapper la cible dans une arène à part. L'étage est réussi dès que le seuil est atteint.
- **Battre son record** : plus de frappes ou objectif atteint plus vite, gardé définitivement.
- **Jouer le défi du jour** : ouvert après l'étage 2, tiré des étages déjà réussis, renouvelé à minuit (Bruxelles), avec une petite récompense.
- **Couper le réseau ou recharger** : une partie terminée est gardée sur l'appareil et envoyée au retour, dans les deux heures.

La Tour ne touche ni le minage, ni le classement, ni les missions, ni les duels.

## Barème choisi, réglable

Panel → 🧩 Épreuves → « Tour des mineurs ». Chaque changement crée une version et ne touche pas les parties en cours.

| Étage | Objectif | Première réussite (une fois par compte) |
|---|---|---|
| 1 | 30 frappes en 30 s | 2 bois, 5 pierre |
| 2 | 60 en 45 s | 3 bois, 1 herbe |
| 3 | 100 en 60 s | 4 bois, 10 pierre, 2 herbes |
| 4 | 160 en 75 s | 5 bois, 3 herbes |
| 5 | 220 en 90 s | 6 bois, 3 herbes, 2 baies |
| 6 | 330 en 120 s | 8 bois, 4 herbes, 1 rune commune |
| Défi du jour | 30, 45 ou 60 s, au rythme d'un étage réussi | 1 bois, 5 pierre, 1 herbe, une fois par jour |

- **Raison** : l'étage 6 demande 2,75 frappes par seconde ; les duels réels se jouent autour de 6 à 8,5. Les récompenses restent petites.
- **Limites du panel** : jamais plus de 4 frappes par seconde demandées.
- **Rune de l'étage 6** : si aucune rune n'est utilisable, 5 bois à la place.
- **Rien d'autre** : ni pièce, ni gemme, ni XP, ni œuf, ni graine, ni place au classement.

## Vérifié automatiquement

- **Tests** : profil CRITIQUE, 346 fichiers sur 346, 2728 tests sur 2728 verts en 17 min 16 s (arbre `fc6f36ff2706`). Preuve réutilisée sur `develop` et la release, au contenu identique.
- **GitHub Actions** : succès sur [la branche `e46ca37`](https://github.com/ReC82/Dig/actions/runs/52555909655), [develop `84f10f7`](https://github.com/ReC82/Dig/actions/runs/52559212192) et [main `84f10f7`](https://github.com/ReC82/Dig/actions/runs/52560086697).
- **Version servie** : `1.0.0+84f10f7` sur les deux domaines (réponse 200).
- **Navigateur** (serveur de test) : vraie partie 55 contrôles sur 55 en 320 FR, 390 NL et PC EN au clavier ; essai et panel 30 sur 30. La vraie partie a été rejouée sur le code livré. L'essai et le panel ont été joués juste avant une dernière retouche d'une ligne, qui ne concerne que la relecture du compte en pleine partie. Un premier passage a échoué à cause du script de test, corrigé ; le jeu n'était pas en cause.
- **Nouveau fichier de tests (14)** : seuil exact et fenêtre stricte, refus anti-triche, récompense unique, double envoi, autre appareil, délai de deux heures, panne pendant le versement (rien n'est écrit), défi du jour à la date de Bruxelles, changement de barème, duels et minage intacts, essai isolé (base entière comparée, compte ordinaire et `lody`).

## Recette accélérée (#219)

- **Chemin** : Dig → Épreuves → Tour des mineurs → « Essayer gratuitement (1 min) ».
- **Durée** : 35 s, jouée par la session.
- **Attendu** : deux étages de 10 s (15 puis 25 frappes), réussite, récompense simulée, « Rejouer ».
- **Isolé** : aucune ressource, aucun record ni étage réels.
- **Limites** : objectifs plus courts que dans la vraie Tour.

## Réel à observer à l'usage, sans bloquer

Taux de réussite des étages 5 et 6 selon l'appareil (tableau du panel), confort sur un vrai téléphone.

## Recette UX

- **Tenus sur captures 320, 390 et PC** : étages et bouton « Commencer » visibles, aucun débordement ni défilement horizontal, règles repliées, bouton Retour, clavier. Sur téléphone, le nom d'étage est raccourci pour ne rien couper.
- **U13 et U14** : trois illustrations créées pour la Tour, retour visuel à chaque frappe et à la réussite, mouvements réduits respectés. Aucune image provisoire.
- **Phrase d'essai** : une fois à l'entrée. Aucun mot de bêta dans l'écran.
- **Non corrigé** : dans le panel, la case « Défi du jour ouvert » est mal alignée et le tableau défile dans sa carte.
- **Non testé** : téléphone réel, lecteur d'écran réel.

## API IA

Trois appels image (`gpt-image-2.5-flare`), environ 0,21 USD, aucun échec : l'illustration de la Tour, la cible et la récompense finale.

`node tools/icons/ai-usage.js`, décembre 2026 : 656 appels (40 échecs), 39,25 USD, dont `tour-246` 3 appels, 0,21 USD.

## Livraison

- **Mise en ligne** : 29/12/2026 à 17:08 (Bruxelles), `5afd7b8` → `84f10f7`. Sauvegarde vérifiée : `~/backups/dig/dig-20261229-170811-pre-deploy-84f10f7.sqlite`.
- **Copie de la base** : empreintes de six tables (comptes, sauvegardes, classements, saisons, ligues, suivi des frappes) identiques avant et après démarrage.
- **Production** : nombre de lignes identique sur dix tables, `quick_check` = ok, aucune erreur dans le journal.
- **Changelog joueur** : `2026-12-29-tour-des-mineurs` (nouveauté, majeure). **Bientôt** : aucune annonce, la Tour est ouverte dès la livraison.
- **Drapeaux** : `tower` et `tower_trial`, absents → bêta réelle et test gratuit.
- **Retour arrière** : mettre `tower` sur OFF dans le panel, puis revenir à `5afd7b8` si besoin. Records, étages réussis et ressources sont conservés.

## Décisions prises seul

- Objectifs du ticket gardés tels quels ; récompenses choisies par la session.
- Une partie terminée hors ligne reste valable deux heures.
- Un record est lié à son objectif : si le panel change un étage, l'ancien record est gardé et un nouveau commence.

**Pour la suite** : #249 peut ouvrir la Tour par l'identifiant de mode `tower` et lire la même progression.

**Questions au propriétaire** : aucune. **Classement** : Après lancement.

## Nettoyage

Serveurs de test arrêtés, copie de la base supprimée. Bilan de l'outil :

**Nettoyage fin de ticket #246** : 4 élément(s) supprimé(s) (703.8 Mo) · libre 19.76 Go → 20.44 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-246-b1jfiM (13.5 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-246/server/data/e2e-246.sqlite (9.0 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-84f10f7 (340.6 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-246 (340.7 Mo)
