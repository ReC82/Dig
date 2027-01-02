# #160 — Niveau du joueur et premières compétences

Ticket : https://github.com/ReC82/Dig/issues/160 · Session DIGORCH du 02/01/2027

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous), `8f09727` (02/01/2027 13:11, heure de Bruxelles) — en attente de recette**

Déjà livré : rien de ce ticket, il était au registre d'idées jusqu'au GO du 02/01 → Cette session : XP permanente, niveaux, points et trois compétences dans le Profil.

## 2. Essai à faire dans le vrai jeu

1. **Profil → Compétences** : ton niveau, ton XP et tes points y sont déjà, calculés sur ce que tu as miné depuis le 30/10.
2. **Main experte → Apprendre le rang 1** → Confirmer. Coût réel : 1 point, choix définitif.
3. **Village → Scierie** : la durée affichée baisse de 2 % (10 min → 9 min 48 s), avec la mention « Main experte ». Lance une planche.
4. Casse quelques blocs à la main, puis reviens dans Compétences → **D'où vient mon XP** : ils s'ajoutent à « Aujourd'hui ».
5. **À partir du lundi 4 janvier** : Endurance du mineur s'ouvre. Chaque rang ajoute 1 % à la réserve de ta pioche, sans coup offert.

## 3. Barème retenu

Celui du ticket, sans changement. Tout se règle dans le panel → Jeu & minage → ⭐ Niveau du joueur.

| Source | XP |
|---|---|
| Bloc cassé à la main et validé | 1 |
| Nouvelle espèce, lieu, collection terminée, bâtiment | 10, une seule fois chacun |
| Première fabrication d'un objet, défi réussi | 5, une seule fois chacun |

Passer du niveau n au suivant demande 50 + 25 × (n − 1) XP. Chaque niveau donne 1 point ; le rang 1 coûte 1 point, le rang 5 en coûte 5.

| Compétence | Par rang | Rang 5 | Où |
|---|---|---|---|
| Endurance du mineur | +1 % de réserve de pioche | +5 % | Saisons commencées à partir du 04/01 |
| Main experte | −2 % de durée | −10 % | Nouvelles planches et pièces mécaniques |
| Canalisation | +1 mana max | +5 | Magie ouverte et sort appris |

## 4. Équilibre simulé

Outil : `tools/balance/player-xp-160-sim.js`. Hypothèse : 4 premières fois la première semaine, puis 2 par semaine, à 8 XP en moyenne.

| Blocs à la main par saison | Après 1 saison | 4 saisons | 12 saisons | 26 saisons |
|---|---|---|---|---|
| 50 | niveau 2 | 4 | 7 | 11 |
| 150 | 3 | 7 | 12 | 18 |
| 350 | 5 | 10 | 18 | 27 |
| 750 | 7 | 15 | 26 | 39 |
| 1 500 | 10 | 21 | 37 | 55 |

- **XP par heure** : autant que de blocs cassés à la main. À 120 blocs par heure, le niveau 2 arrive en 25 min et une compétence complète en 28 h de minage.
- **Coût** : une compétence complète = 15 points, niveau 16, 3 375 XP. Les trois = 45 points, niveau 46, 27 000 XP.
- **Minage** : au rang 5, la réserve passe de 5 000 à 5 250 coups. Cela donne au plus 250 coups de plus par jour, soit environ 5 blocs (53 coups par bloc en moyenne cette saison), et rien à qui revient avant que sa réserve soit pleine. Un effet compétitif existe donc, mais il est petit.
- **Fabrication** : 10 planches passent de 100 à 90 min au rang 5. Un atelier occupé sans arrêt produirait 11 % de plus, avec les mêmes matériaux par planche.

## 5. Joueurs existants

Crédit unique, calculé avec le même barème, sur les seules preuves du serveur :

| Compte (anonyme) | Blocs repris | XP | Niveau | Points à dépenser |
|---|---|---|---|---|
| A | 2 448 | 3 073 | 15 | 14 |
| B | 499 | 499 | 5 | 4 |
| C | 247 | 247 | 4 | 3 |
| D | 235 | 235 | 4 | 3 |
| E | 215 | 215 | 3 | 2 |
| F | 128 | 138 | 3 | 2 |
| G | 31 | 36 | 1 | 0 |
| H | 0 | 0 | 1 | 0 |

- **Non repris** : 270 blocs des saisons d'avant le 30/10/2026. Le serveur ne vérifiait pas encore les blocs : ces compteurs venaient du navigateur.
- Aucun point n'a été dépensé à la place d'un joueur.

## 6. Règles utiles à connaître

- **Comptés comme au classement** : un bloc transformé par une rune puis cassé à la main donne 1 XP. Auto-Dig, bombes, magie, clés, essais et blocs refusés n'en donnent pas.
- **Main experte** ne touche ni la carriole, ni le charbon, ni une fabrication déjà lancée. L'Autel du bois calcule son prix sur le temps qui reste vraiment.
- **Canalisation** n'ouvre pas la magie : aujourd'hui, les joueurs sans magie la voient verrouillée et ne peuvent rien y dépenser.
- **Choix définitif** : pas de redistribution par le joueur. Si une compétence est rééquilibrée, le panel rend exactement les points dépensés, à tous, avec trace.
- **LODYNOOB** : sa remise à zéro efface XP, points et rangs, et ne recompte rien d'ancien.
- **Pour #300** : le niveau acquis se lit avec `playerXp.levelOf(userId)`. Aucun dégât n'est changé ici.

## 7. Vérifications

- **Tests locaux** : profil CRITIQUE, 411/411 fichiers, 3305/3305 verts, 23 min 14 s (arbre `8d993df301c8`). Preuve réutilisée pour `develop` et la release, contenu identique. Deux passages précédents avaient trouvé trois oublis de raccordement (menu et aide du panel, liste du point « nouveau »), corrigés avant la livraison.
- **GitHub Actions** : branche [success](https://github.com/ReC82/Dig/actions/runs/53292731209), `develop` [success](https://github.com/ReC82/Dig/actions/runs/53295214740), `main` [success](https://github.com/ReC82/Dig/actions/runs/53295484270).
- **Nouveaux tests** `test/player-xp-160.test.js` (13) : courbe exacte, crédit du passé, sources admises et exclues, rejeu, deux appareils, plusieurs niveaux d'un coup, double tap, rangs 1, 2 et 5, commandes en cours, aucune recharge offerte, verrous, arrêt et réouverture, remboursement, réglages, cinq langues.
- **Navigateur** (serveur de test) : `test/e2e/player-xp-160.e2e.js`, 115 contrôles, 0 échec, en 320 FR, 320 NL, 390 ES, 390 IT, PC EN et au panel.
- **Non vérifié** : téléphone réel. L'ouverture de l'Endurance le 04/01 est prouvée en changeant la date de saison dans la base de test, pas observée en production.

## 8. Déploiement

- SHA déployé et servi : `8f09727` sur les deux domaines (200), scripts et image servis, journal sans erreur, `quick_check` ok.
- Copie de la base avant déploiement, deux démarrages : comptes, parties, classements, inventaires, Diglings et fabrications identiques ; le second démarrage ne recrédite rien. Même comparaison avec la production après mise en ligne : mêmes résultats.
- Ajouts seulement : huit tables, une décision, un drapeau et l'actualité.
- Sauvegarde vérifiée : `dig-20270102-131058-pre-deploy-8f09727.sqlite`. Page d'accueil chargée en 390 et 1280 px sans erreur de script (sans compte connecté). Version précédente : `a81e906`.

**Retour arrière** : d'abord le drapeau `player_xp` sur OFF dans le panel (XP, niveaux, points et rangs sont gardés), ensuite seulement le code `a81e906`. Jamais la base.

## 9. Recette UX

- Captures 320, 390 et PC relues. Le bouton « Apprendre » est visible sans défiler, les boutons font au moins 44 px, aucun défilement horizontal (U2, U15, U16).
- Historique et règles sont repliés. Aucun mot de développement à l'écran.
- U13 : quatre illustrations originales, aucun placeholder. U14 : lueur de la carte et pastille du rang à l'apprentissage, barre animée ; arrêtés si l'appareil demande moins d'animations.
- Un niveau gagné = un seul message court, même pour plusieurs niveaux. Rien par bloc.

## 10. API IA

4 images (`gpt-image-2.5-sunburst`), gardées au premier essai, environ 0,33 USD estimé. Aucun texte généré par IA. Sortie de `ai-usage.js` : 2027-01 : 6 appels, 0 échec, 0,49 USD pour tout Dig.

## 11. Annonces et drapeaux

- Changelog joueur : `2027-01-02-niveau-du-joueur` (nouveauté). Bientôt : aucune annonce, la fonction est livrée active.
- Drapeau : `player_xp` absent → ouvert à tous les inscrits. Point « nouveau » sur Profil → Compétences.
- Audit des drapeaux : 101 lignes, 1 restreinte (magie du mineur, exception documentée), 0 à examiner. `player_xp` : ouvert à tous.

## 12. Choix faits seul

- **XP relue dans les preuves** plutôt que donnée par chaque écran : rien à gagner en rejouant une requête, et rien de perdu si la fonction est coupée un moment.
- **Décorations du village** : pas d'XP, sinon elles deviendraient la façon la plus facile d'en gagner.
- **Défis du jour** : pas d'XP, car ils se répètent. Seuls les niveaux fixes comptent.
- **Pas d'essai rapide** : l'effet se voit tout de suite à la Scierie.

## 13. Décisions demandées

Aucune décision utilisateur nécessaire.

## 14. Reste à réaliser

Rien dans ce ticket. La formule de dégâts des sorts reste dans #300.

## 15. Nettoyage

**Nettoyage fin de ticket #160** : 5 élément(s) supprimé(s) (912.3 Mo) · libre 16.83 Go → 17.71 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-160-4rbSLb (23.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-160/server/data/test-trial-hub-269-1373029.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-160/server/data/test-trial-hub-269-1387026.sqlite (968 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-8f09727 (443.6 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-160 (443.6 Mo)
