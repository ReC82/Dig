# Ticket #170 — Régimes alimentaires par espèce et butins naturels d'expédition

- Ticket : #170 « [P2][Diglings] Régimes alimentaires par espèce et butins naturels d'expédition » — https://github.com/ReC82/Dig/issues/170
- Session DIGORCH du 26/12/2026.

## 1. État réel

**Déployé en production `5dbd2bc` le 26/12/2026 à 04:57** (Bruxelles), en attente de ta recette. Les butins naturels ne sont
**pas** ouverts au public.

- **Pour tous les joueurs** : le régime de l'espèce est affiché, à titre d'information.
- **Pour l'Opalisse de recette seulement** : les butins naturels, dans un inventaire de recette jamais crédité.
- **Inchangés** : expéditions publiques (Lisière, bois 4–8, 2 h) et Niviko (#168).

## 2. Résultat

### Régimes proposés (un par espèce, jamais par individu, type ou rareté)

| Régime | Espèces |
|---|---|
| 🌿 Herbivore | Fougerol, Glaisor, Aerolo (#177) · **Mousselin**, **Ambrelin** (brouillon) |
| 🍖 Carnivore | Frimal (#177) |
| 🪲 Carnivore insectivore | Cendrako (#177) · **Taupyre** (taupe), **Opalisse** (pangolin) |
| 🐟 Carnivore piscivore | Nacrelle (#177) |
| 🍽️ Omnivore | Prismalo, Fulgaro (#177) · **Lithor**, **Niviko** (descriptif : ses expéditions ne changent pas) |

En gras : associations ajoutées ici, écrites une seule fois et seulement sur une fiche sans régime. Hors brouillon, l'équilibre
est de 4 herbivores, 5 carnivores et 4 omnivores. Le régime apparaît sur la carte d'un Digling éclos (inventaire et maison du
village) et dans le bestiaire pour les espèces découvertes. Une espèce cachée ne donne aucun indice, même dans les données
envoyées au navigateur.

### Catalogue de départ (10 ressources, identifiants stables)

| Ressource (`id`) | Famille | Rareté | Lisière des bois | Rives du lac |
|---|---|---|---|---|
| Baies des bois (`baies`) | plante | commun | 1–2 | — |
| Herbes sauvages (`herbes`) | plante | commun | 1–2 | 1–2 |
| Roseaux (`roseau`) | plante | peu commun | — | 1 |
| Insectes (`insectes`) | insecte | commun | 1–2 | 1–2 |
| Soie sauvage (`soie`) | insecte | peu commun | 1 | — |
| Poisson (`poisson`) | poisson | commun | — | 1–2 |
| Viande sauvage (`viande`) | gibier | commun | 1–2 | — |
| Cuir (`cuir`) | gibier | peu commun | 1 | — |
| Graine de roncier (`graine_roncier`) | graine | rare | 5 % | — |
| Graine de roseau (`graine_roseau`) | graine | rare | — | 5 % |

Quantités par trouvaille. Le bois reste lié à la Lisière, quel que soit le régime.

- **Le lieu** fixe ce qui s'y trouve ; **le régime** filtre : herbivore = plantes et graines ; carnivore = gibier, poisson,
  insectes ; insectivore = insectes ; piscivore = poisson ; omnivore = plantes, graines, insectes, poisson.
- **2 trouvailles par sortie**, tirées selon la rareté (poids 60 / 25 / 10), donc le même nombre pour tous les régimes, puis
  un jet de graine de 5 %. Au plus une graine par sortie.
- Un piscivore à la Lisière ne trouve rien pour son régime : l'écran le dit avant le départ, il rapporte le bois seul.
- **Rives du lac** : destination nouvelle, visible de la créature de recette seulement.
- Ni faim, ni nourrissage, ni malus, ni vente, ni recette de fabrication.

### Contrat pour #171 (cultures) et #188 (aventures)

`server/creatureForage.js`, `CONTRACT_VERSION = 1`. Chaque graine porte `seed = { plantId, harvest, zoneId }` : roncier → `baies`
(Lisière), roseau → `roseau` (Rives du lac). Un nouveau lieu = une table de butins et une zone ; un nouveau régime = une ligne.

### Fichiers

`server/creatureForage.js` (nouveau : données et tirage), `server/creatureExplore.js` (branchement recette),
`server/creatures.js` (régimes), `public/js/creatures.js`, `public/css/creatures.css`, panel admin, `server/news.js`.

## 3. Procédure de test (propriétaire, environ 5 min + 30 min d'attente)

1. Jeu → Collection → 🎒 Inventaire → 🦎 Diglings : l'Opalisse affiche « 🪲 Insectivore », Niviko « 🍽️ Omnivore ».
2. Opalisse → 🧭 Exploration : deux destinations. Lisière = bois + insectes et soie ; Rives du lac = insectes.
3. Pour essayer les autres régimes : panel → 🥚 Diglings → 🧪 Tests admin → Exploration → « 🌿 Régimes et butins naturels » →
   « Régime simulé » = Herbivore → Enregistrer, puis recharger le jeu. Les butins proposés changent.
4. Pour voir une graine sans attendre : « Chance de graine » = 100, enregistrer, partir (30 min, ⚡30), revenir et récupérer.
   Attendu : pastilles illustrées et graine en bleu, « non crédité » ; « 🧪 Inventaire de recette » mis à jour ; l'onglet
   Inventaire réel ne bouge pas. Remettre ensuite 5 % et « régime de l'espèce ».
5. Le tableau du panel donne les butins de chaque espèce dans chaque lieu.

## 4. Vérifications

- **Tests locaux** : `validate.js`, profil CRITIQUE, 270/270 fichiers, **2036/2036 verts** en 13 min 47 s (arbre `05754e7c5d5c`,
  commit `2742256`). Preuve réutilisée pour develop et la release (même arbre).
- **GitHub Actions** : premier run de la branche (`0551bfe`) **en échec**, `test/admin-domains-162.test.js` : marge en trop sur le
  tableau du panel. Le même échec était apparu en local ; corrigé dans `2742256`. Ensuite, success :
  [branche `2742256`](https://github.com/ReC82/Dig/actions/runs/51891751390) ·
  [develop `5dbd2bc`](https://github.com/ReC82/Dig/actions/runs/51893261497) ·
  [main `5dbd2bc`](https://github.com/ReC82/Dig/actions/runs/51893496942).
- **Version servie** : `1.0.0+5dbd2bc` sur dig.lodygames.com et dig.lodylands.com (200).

- `test/creature-forage-170.test.js` (8 tests) : compatibilité espèce/régime/lieu, absence de minerai, graine rare (4 000
  tirages par cas), butin figé au départ, retour après 26 h d'absence, une seule récupération, inventaire réel et journal
  inchangés, zone publique et crédit réel refusés, Niviko inchangé, réglages bornés, OFF du panel respecté.
- Parcours Chromium `test/e2e/forage-170.e2e.js` : **26/26** (320 / 390 / PC, FR/EN/NL/ES, double clic, panel), joué
  sur `0551bfe` ; seule la marge du tableau admin a changé depuis.
- **Non fait** : essai sur téléphone réel ; sortie de 30 min en temps réel (l'horloge est avancée dans la base de test).
- Limite : l'interface des Diglings n'a pas de version italienne (déjà le cas) ; seuls les noms de régimes et de ressources
  sont traduits en italien.

**Données des joueurs** : aucune table ni colonne ajoutée. Seules les fiches d'espèces sans régime sont complétées, et les
réglages d'exploration reçoivent un bloc `forage`.

## 5. Déploiement

- SHA `5dbd2bc` (avant : `f913425`). Sauvegarde vérifiée : `dig-20261226-045724-pre-deploy-5dbd2bc.sqlite`.
- Copie de la base de production : démarrage correct, 4 décisions #170 appliquées, `quick_check` ok ; copie supprimée.
- Production : empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` identiques
  à la sauvegarde ; `quick_check` ok ; journal sans erreur. Réglages d'exploration : seul le bloc `forage` est ajouté.
- **Retour arrière** : panel → butins naturels sur OFF. Pour le code : `git -C /home/ubuntu/Dig reset --keep f913425` puis
  `sudo systemctl restart dig` (base à conserver).
- Audit des drapeaux : inventaire identique avant et après, 1 restriction documentée, 0 à examiner.

- Drapeaux (#139) : aucun drapeau joueur modifié ; l'interrupteur de recette `forage.enabled` passe de OFF à ON (créature de
  recette seulement).
- Changelog joueur : `2026-12-26-regimes-diglings` (nouveauté mineure, régime affiché) ; publication automatique
  10 min après la mise en service, non encore constatée à la rédaction.
- Bientôt : annonce `expeditions-naturelles` ajoutée, sans date. À archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- Ressources **absentes du catalogue réel** : elles ne peuvent entrer ni dans l'inventaire réel, ni dans une vente ou un coût.
  L'ouverture publique demandera donc une petite livraison, en plus de ton GO.
- **Régime simulé** dans le panel : l'Opalisse est la seule créature de recette, sinon un seul régime serait testable.
- **Une destination de plus** (Rives du lac), pour montrer l'effet du lieu et préparer les deux lieux connus de #188.
- Même nombre de trouvailles pour tous : l'omnivore a plus de choix, pas plus de volume.

## 7. Décisions demandées au propriétaire

1. **Régimes proposés** : d'accord avec Lithor et Niviko omnivores, Taupyre et Opalisse insectivores, Mousselin herbivore ?
   Recommandation : oui. Modifiable dans la fiche de l'espèce.
2. **Après ta recette, ouverture publique des butins naturels ?** Recommandation : oui à la Lisière et aux Rives du lac, avec
   le barème de recette, idéalement avec #171 pour que les graines servent. Rien ne s'ouvre sans ton GO.

## 8. Reste à faire

- Ouverture publique après GO ; cultures (#171) ; lieux et aventures (#188).
- Signalé, non traité : la créature marche à reculons (#186).

## API IA

11 appels image, une image par appel, aucun second essai : 10 ressources (`gpt-image-2.5-sunburst`, 0,82 USD) et la destination
(`gpt-image-2.5-flare`, 0,06 USD), soit **≈ 0,87 USD**. Aucun appel texte. `ai-usage.js` : décembre 22,99 USD, aucun refus
« insufficient_quota ». L'image « insectes » avait été refusée pour un pixel de coin presque transparent (alpha 1/255) :
résidu invisible effacé par script, sans nouvel appel. Images et provenance dans `art/creatures/exploration/`.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action visible, pastilles courtes, règles derrière ⓘ, inventaire de recette replié,
aucun débordement, visuels IA dans le style Dig (U13), apparition animée unique du butin avec mouvement réduit respecté (U14).
Non tenu : à 320 px, un omnivore a jusqu'à quatre lignes de pastilles par lieu. Placeholder restant : les emojis dans le
message bref de récupération.

## Nettoyage

Bilan `end-ticket 170 --apply --remove-worktree` : 2 éléments supprimés (198,6 Mo : dossier de session 4,6 Mo, worktree du
ticket 193,9 Mo), 0 conservé, **0 échec**. Copie de la base de production et worktree de release supprimés avant.
