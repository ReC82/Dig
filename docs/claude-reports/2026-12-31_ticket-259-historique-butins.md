# Ticket #259 — Historique des butins et fiche de retour d'expédition

- Ticket : [#259](https://github.com/ReC82/Dig/issues/259) — [P2][Diglings/Exploration] Historique détaillé des butins
- **Statut : EN LIGNE — BÊTA RÉELLE (tous)** — en attente de recette — déployé (SHA `29f8b9e`)
- Déjà livré : expéditions, sacoches, historique d'XP, mais un butin annoncé par un petit message en haut → Cette session : une vraie fiche de retour, l'historique des butins avec le détail des bonus, et le contrôle du « +1 bois ».
- Classement : **Après lancement**.

## 1. Le « +1 bois » de la sacoche est-il versé ?

**Oui, une seule fois, et aucune correction n'était nécessaire.** Contrôle en lecture seule de la base de production le 31/12/2026 :

- 367 lignes de butin sur 367 correspondent à exactement un mouvement d'inventaire : 0 écart.
- 8 bonus de sacoche sur 8 versés une fois. Le bois restant, bonus retiré, est toujours dans la fourchette du lieu.
- Aucun bonus de niveau n'avait encore été gagné par un joueur : ce cas est prouvé par les tests, pas par la production.

## 2. Ce qui change pour les joueurs

- **Fiche de retour** : plein écran sur téléphone. Digling, lieu, ressources avec icônes et quantités, bonus, XP, puis « OK ». Elle remplace le petit message du haut.
- **Ouverture** : sur Dig, Quotidien ou la carte du village, après 3 s sans toucher l'écran. Jamais pendant un duel, une épreuve, une Rage, un minage ou une autre fenêtre. En attendant, une pastille « Butin prêt », à toucher quand on veut.
- **Plusieurs retours** : une seule fenêtre, un total, une section par Digling, un seul bouton.
- **Aventure** : « Lieu découvert », sans butin.
- **Historique** : Exploration → « Historique » (tous les Diglings) ; fiche d'un Digling → Historique → « Butins ». Filtres par Digling, lieu, ressource et période, totaux, 12 sorties par page.
- **Détail** : « 2 trouvés · +2 grande besace », bonus de niveau, graine garantie, durée, niveau et sacoches au départ.
- FR, EN, NL, ES et IT.

## 3. Ce que couvre l'historique

- Toutes les vraies sorties récoltées depuis le 25/12/2026 : 114 expéditions et 3 aventures au moment du déploiement.
- Les six premières expéditions, avant le 28/12, n'ont pas gardé leurs bonus : total affiché et « Détail des bonus indisponible ». Rien n'est deviné.
- Essais gratuits et bac à sable exclus. Consulter l'historique ne crédite rien.
- Les sorties récoltées avant cette version n'ouvrent pas de fiche.

## 4. Panel

Créatures → « 🧾 Butins crédités : contrôle des retours réels » → « Vérifier » : compare butin promis, registre et inventaire, sans nommer de joueur et sans rien corriger.

## 5. Technique

- `server/tripHistory.js`, `public/js/trips.js`, `public/css/trips.css`. L'historique lit les registres existants, déjà écrits dans la transaction du crédit : pas de second registre.
- Une table ajoutée, `creature_trip_recaps` (fiche vue ou non). Aucune table existante modifiée, aucun drapeau.
- Aucune règle de butin, probabilité ou durée changée.
- Branche `feature/259-historique-butins`. SHA sur `develop` : `29f8b9ee4b08c339e5d53beecb72d7bcda98195a`.

## 6. Vérifications

- **Tests locaux** : profil CRITIQUE, 385/385 fichiers, 3082/3082 verts en 20 min 53 s (arbre `b838ad995a5a`). Preuve réutilisée sur `develop` et la release, contenu identique. Nouveau fichier : `test/trip-history-259.test.js` (11 tests).
- **Premier passage : 1 échec sur 3082**, en local comme sur GitHub. Un test interdit aux moteurs de jeu de lire la Résonance ; l'historique la transmet pour dessiner le portrait. Le fichier a été ajouté à la liste autorisée, avec un contrôle qu'il ne s'en sert que pour l'affichage.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52888796441) success · [develop](https://github.com/ReC82/Dig/actions/runs/52891431726) success · [main](https://github.com/ReC82/Dig/actions/runs/52891450969) success.
- **Navigateur** (Chromium) : 59 contrôles verts en 320 NL et ES, 390 FR et IT, PC EN : attente pendant une Rage ou un geste, rechargement, second appareil, réseau coupé, trois retours groupés, filtres, bouton du panel. Aucun double crédit.
- **Anciens parcours navigateur** : sept adaptés à la nouvelle fiche. Deux sont entièrement verts (`bags-256`, `mes-diglings-252`). Les cinq autres (`training-214`, `event-diglings-229`, `destinations-253`, `seed-guarantee-227`, `adventures-188`) gardent des échecs **identiques sur la version précédente** : textes et écrans changés par des tickets antérieurs. `training-214` s'arrête avant la partie adaptée, qui n'a donc pas été rejouée. Ils ne font pas partie de la suite automatique.
- **Copie de la base de production** : 11 tables de joueurs identiques avant et après démarrage, contrôle du panel sans écart, 117 sorties relues en 136 ms avec des totaux égaux au registre, aucune ancienne fiche à ouvrir. Copie supprimée.
- **Version servie** : `1.0.0+29f8b9e` ; les deux domaines répondent 200.
- **Non vérifié** : téléphone réel, lecteur d'écran, et une fiche ouverte par un vrai retour en production.

## 7. Déploiement

- Déployé le 31/12/2026 à 04:07 (Bruxelles), version précédente `81a5983`. Sauvegarde vérifiée : `dig-20261231-040733-pre-deploy-29f8b9e.sqlite`.
- Après déploiement : mêmes empreintes sur 11 tables de joueurs, journal du service sans erreur.
- Retour arrière : revenir à `81a5983` ; la table ajoutée reste sans effet et aucun butin n'est perdu. Pas d'interrupteur dans le panel.

## 8. Test à faire dans le jeu

1. **Collection → Diglings → un Digling prêt → Activité → « Partir »** (30 min environ, ⚡10, aucune pièce). Si un Digling est déjà rentré, passe à l'étape 2.
2. À son retour, reste sur **Dig** sans toucher l'écran 3 s, ou touche **« Butin prêt »** → **Récolter** : la fiche montre le butin et chaque bonus → **OK**.
3. **Collection → Diglings → Exploration → Historique** : la sortie est en haut, avec les quantités de la fiche.

Pas d'essai rapide créé : facultatif depuis la règle #219 du 30/12.

## 9. Recette UX

- **U1 à U17 tenus** sur les [captures](ticket-259/captures.webp) 320, 390 et PC : boutons d'au moins 44 px, sauf la pastille « Butin prêt » sur petit écran (24 px visibles, environ 40 px touchables, faute de place), rien de coupé, aucun défilement horizontal, aucun mot « bêta ».
- Corrigé pendant la recette : pastille qui couvrait le bouton Bonus à 320 px, contenu visible derrière le bouton OK, touche Échap sans effet après la fiche ou après un filtre.
- U13 : images existantes des Diglings, lieux et ressources réutilisées. U14 : apparition courte du butin, supprimée si le téléphone demande moins d'animations.

**API IA** : aucun appel. **Changelog** : `2026-12-31-retour-expedition` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe. **Drapeaux** : aucun touché. **Point « nouveau »** : aucun, ce n'est pas une nouvelle zone.

## 10. Choix faits seul

- **La récolte reste volontaire** : le butin est caché jusqu'à « Récolter ».
- **« Plus tard »** : la fiche ne se rouvre seule que pour un nouveau retour ; la pastille reste.
- **Lue sur un appareil, lue partout.**

## 11. Décision demandée au propriétaire

Aucune.

## 12. Reste à réaliser

Rien dans ce ticket.

## 13. Nettoyage

**Nettoyage fin de ticket #259** : 4 élément(s) supprimé(s) (579.2 Mo) · libre 17.75 Go → 18.31 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-259-utbc3E (176.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-259/server/data/test-trial-hub-269-152810.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-259/server/data/test-trial-hub-269-166582.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-29f8b9e (401.1 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-259 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
