# Ticket #120 — Les fenêtres de découverte attendent la fin de la Rage

Lien : https://github.com/ReC82/Dig/issues/120 · session DIGORCH du 28/12/2026 · classement : après lancement

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `410b7d1` (28/12 13:04), en attente de ta recette. Branche
`fix/120-differer-pendant-rage`, `develop` et `main` : `410b7d1`.

Déjà livré : la fenêtre illustrée des objets de collection (07/12, validée). Cette session : elle ne coupe plus une Rage.

## Ce qui change

Pendant une Rage, un objet de collection, un souvenir du mois ou un œuf est à toi tout de suite, mais sa fenêtre attend. Un court
message « Découverte ! » s'affiche en haut de l'écran, hors du bloc. À la fin de la Rage, les fenêtres s'ouvrent une par une, dans l'ordre.
Hors Rage, rien ne change.

| Fenêtre | Pendant une Rage |
|---|---|
| Objet de collection, souvenir du mois, œuf | Attend la fin de la Rage |
| Coffre de la mine | Contenu crédité et annoncé en bref, bloc suivant aussitôt ; la fenêtre vient après |
| Trophée de collection complète | Attend, à son tour dans la même file |
| « Quoi de neuf », invitation à installer, annonce des duels | Ne s'ouvrent pas seuls ; reviennent plus tard |
| CAPTCHA, partie reprise sur un autre appareil, confirmations d'achat ou de bombe | Jamais retardés |
| « Pendant ton absence » | Inchangé : s'ouvre seulement au chargement, après une absence |

- **Écran libre d'abord** : après la Rage, la fenêtre attend aussi la fin d'un CAPTCHA, d'un duel, d'un combat de grotte, de la mine d'essai
  des potions ou la fermeture d'une autre fenêtre.
- **Derniers coups** : la première fenêtre ne peut pas être fermée pendant 0,9 s, pour qu'un coup de fin de Rage ne la ferme pas.
- **F5 ou coupure** : souvenirs et œufs sont représentés par le serveur, comme avant. Les objets de collection non vus sont maintenant
  gardés sur l'appareil, par compte, et ne reviennent que s'ils sont vraiment possédés et jamais lus. Après un F5, les fenêtres attendent
  de savoir si une Rage est en cours (8 s au plus).
- **Rage** : durée, gains, coûts, classement et œufs inchangés. Aucun changement côté serveur, aucune migration.

Fichiers : `public/js/main.js` (file et attente), `rage.js`, `pvp.js`, `i18n.js` et italien, `test/discovery-rage-120.test.js`,
`test/e2e/discovery-rage-120.e2e.js`.

## Vérifications

- **Tests locaux** : profil STANDARD, 128 fichiers sur 321, 1081/1081 en 4 min 55 s (arbre `704db3bdb3fc`) ; preuve réutilisée pour `develop`
  et la release. 8 nouveaux tests : sans Rage, plusieurs découvertes dont hebdo et mensuelle, Rage relancée ou en démarrage, CAPTCHA, duel,
  mine d'essai, F5, coffre. Un test existant (#189) a reçu la nouvelle fonction dans son monde simulé.
- **Navigateur, serveur de test** : 36/36 à 320, 390 (tactile) et 1280 px, avec une vraie Rage : maintien de 3 s non coupé, bloc détruit,
  F5 en pleine Rage, puis fenêtres une par une. Les découvertes étaient provoquées par le test, pas tirées au hasard.
- **GitHub Actions** (suite complète) : develop https://github.com/ReC82/Dig/actions/runs/52288443397 vert ;
  main https://github.com/ReC82/Dig/actions/runs/52291106882 vert. Au premier passage sur develop, le lot 3/4 a expiré pendant le
  téléchargement du dépôt, avant tout test ; ce lot seul a été relancé.
- **Copie de la base de production** : démarrage sain, empreintes identiques.

Pour refaire le parcours : commandes en tête de `test/e2e/discovery-rage-120.e2e.js` ; attendu : que des lignes « OK ».

Non vérifié : un vrai téléphone, et une potion de Rage réelle (fermée à tous) ; le code suit la même Rage active, quelle que soit sa source.

## Limites

- La fenêtre d'un coffre en attente est perdue si tu fais F5 avant la fin de la Rage. Son contenu est déjà crédité et a été annoncé.
- Après un F5, l'ordre entre objets de collection et souvenirs peut changer.

## Déploiement

`410b7d1` le 28/12 à 13:04. Sauvegarde vérifiée : `dig-20261228-130437-pre-deploy-410b7d1.sqlite`. Les deux domaines répondent 200 avec
`1.0.0+410b7d1`, `quick_check` ok, journal sans erreur. Une seule partie a changé, par une sauvegarde normale (profondeur et blocs égaux).
Retour arrière : code `a52b210`, sans toucher à la base.

## Test à faire en jeu (environ 2 min)

1. Recharge la page, remplis la jauge et active la Rage.
2. Maintiens 3 s sur les blocs jusqu'à trouver un objet, un souvenir ou un coffre : aucune fenêtre ne doit couper le minage.
3. À la fin de la Rage, les fenêtres s'ouvrent une par une.

Les découvertes sont tirées au hasard : il faudra peut-être plusieurs Rages.

## Choix faits seul

- Les coffres sont inclus : leur fenêtre bloquait aussi le minage pendant une Rage.
- Message « Découverte ! » dans la zone de messages existante, sans nouvelle animation.

## Recette UX, API IA, annonces

- Captures 320, 390 et PC relues : bloc et jauge libres pendant la Rage, fenêtre inchangée ensuite. U13 : aucun nouvel objet, donc aucun visuel.
  U14 : message court existant, mouvement réduit respecté.
- API IA : aucun appel.
- Changelog joueur : `2026-12-28-decouvertes-apres-rage.json` (correction, mineure). Bientôt : rien, c'est une correction. Drapeaux : aucun changé.

## Décisions demandées

Aucune décision utilisateur nécessaire. Reste à réaliser : rien.

## Nettoyage de fin de ticket

**Nettoyage fin de ticket #120** : 3 élément(s) supprimé(s) (313.2 Mo) · libre 21.30 Go → 21.61 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-120-91EtBC (648 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-120/server/data/test-120.sqlite (3.0 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-120 (309.6 Mo)
