# Ticket #189 — [P2][UX Minage] Journal joueur : seulement les événements remarquables

https://github.com/ReC82/Dig/issues/189 · Session DIGORCH du 26/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`2e43d6b`, 26/12/2026 20:45), en attente de ta recette.**
Classement : **Après lancement** (confort de lecture, non bloquant pour le MVP).

## Résultat
Le 📜 Journal ne garde plus que les événements remarquables. Les bombes ne peuvent plus en chasser une découverte.

| Gardé | Plus gardé (le message à l'écran reste) |
|---|---|
| Œuf trouvé (premier, fossile, événement) | Bombe utilisée, refusée ou en essai |
| Gemme réellement créditée, quel que soit le moyen de minage | Rune achetée, activée ou terminée |
| Objet de collection, souvenir d'événement | Rage activée, terminée ou refusée |
| Trophée de collection, badge | Pioche émoussée, de nouveau prête ou rechargée |
| Fragment d'un bloc festif | Apparition d'un bloc festif, fragment remis à plus tard |
| Objectif terminé, potion unique de palier | Clé de coffre refusée |
| Coffre au contenu rare | Coffre à pièces ou à boost |
| Éclosion, butin d'expédition, construction et amélioration au village (onglet Tout) | Bâtiment déplacé |

**Contenu rare d'un coffre** : fragments de relique, objet de collection, bombe ou rune. Les pièces ne comptent jamais, même un gros
lot : il n'y a donc aucun seuil arbitraire. Les coffres de la boutique suivent la même règle ; avant, leur contenu n'était jamais noté.
Un objet de collection sorti d'un coffre n'a qu'une seule ligne.

**Anciennes lignes** : celles de bombe, rune, Rage, pioche et clé, et les coffres à pièces ou à boost, disparaissent à l'ouverture du
Journal. Un coffre à fragments, une ligne inconnue ou un doute est conservé. La limite de 200, l'ordre, les dates et le regroupement ×N
ne changent pas.

**Rien ne change** dans les dégâts, prix, taux, gains, œufs, classement, fenêtres de découverte, journaux du serveur et anti-triche.
Les messages de compte et de sauvegarde restent dans l'onglet Tout.

## Fichiers
- `public/js/notifLog.js` : liste fermée des types gardés, tri au moment d'écrire, anciennes lignes écartées à la lecture.
- `public/js/main.js`, `rage.js`, `village.js` : chaque message déclare son type. `public/js/chests.js` : contenus rares.
- `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` : description du Journal en FR/EN/NL/ES, plus le pilote italien.
- Tests : `test/journal-remarquable-189.test.js`, `test/e2e/journal-189.e2e.js` (nouveaux) ; tests #106 et #120 adaptés.

## Vérifications
- **Tests locaux** : profil STANDARD, 155/291 fichiers, 1319/1319 verts en 5 min 10 s (arbre `28ce4114001c`). Preuve réutilisée pour
  `develop` et la release, au contenu identique.
- **GitHub Actions** : branche `397a278` success, suite complète (https://github.com/ReC82/Dig/actions/runs/51998230712) ; develop
  `2e43d6b` success, « Verdict (STANDARD · preuve réutilisée 397a278) » (https://github.com/ReC82/Dig/actions/runs/51998865182) ; main
  `2e43d6b` success (https://github.com/ReC82/Dig/actions/runs/51999124682).
- **Parcours Chromium** à 1280, 390 et 320 px : journal saturé de 197 anciennes bombes, 40 bombes, coffres, gemme, 4 langues,
  rechargement : tout est vert. Parcours #106 (rafale de 12 s à 10 coups/s) : 66/66.
- **Test unitaire** : 200 bombes, 200 runes, 200 pioches vides et 400 coffres ordinaires laissent en place la découverte antérieure.
- **Non testé** : téléphone réel ; œuf réel en jeu (son enregistrement est testé, pas son tirage, qui n'a pas changé).

Pour rejouer : `node --test test/journal-remarquable-189.test.js`, puis le parcours décrit en tête de `test/e2e/journal-189.e2e.js`.

## Recette UX
Captures relues à 320, 390 et PC : le volet tient dans l'écran, la description est plus courte qu'avant. Aucun nouvel élément de jeu,
donc aucune image ni animation à créer (U13 et U14 sans objet). Un message affiché au moment où l'on ouvre le Journal passe
encore 5 s au-dessus du volet, comme avant.

## API IA
Aucun appel IA.

## Déploiement
- Servi : `1.0.0+2e43d6b` sur dig.lodygames.com et dig.lodylands.com (200), `quick_check` ok, aucune erreur au journal du service.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-204507-pre-deploy-2e43d6b.sqlite`. Aucune migration ; données des joueurs
  identiques avant et après, sur la copie de contrôle comme en production.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 9912b39`, puis `sudo systemctl restart dig`.
- Changelog joueur : `2026-12-26-journal-remarquable` (correction). Bientôt : rien à annoncer, c'est une correction déjà active.

## Test à faire (2 min)
1. Recharge Dig (Ctrl+F5) et ouvre 📜 Journal : les anciens « BOUM ! » ont disparu, tes découvertes sont là.
2. Utilise une bombe : « BOUM ! » s'affiche en haut, mais rien ne s'ajoute au Journal.
3. Ouvre un coffre : une ligne apparaît seulement s'il contient des fragments (ou un objet, une bombe, une rune).

## Choix faits seul
- **Runes, Rage, pioche et clés nettoyées aussi** dans les anciennes lignes, alors que le ticket citait bombes et coffres : ce sont
  les mêmes actions banales, et aucune de ces lignes ne portait un gain.
- **Fragments = contenu rare**, car ton ticket les cite en exemple. S'ils reviennent trop souvent, retirer `relics` de
  `REMARKABLE_TYPES` (`public/js/chests.js`) suffit.
- **Un message de minage sans type déclaré n'est pas gardé** : une future fonction banale ne pourra pas encombrer le Journal par oubli.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à faire
Rien.

## Nettoyage
3 éléments supprimés (285,6 Mo) : dossier de session, base de test, worktree du ticket. Worktree de release retiré. Conservés : 0. Échecs : 0.
