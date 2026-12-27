# Diglings animés — standard PROPOSÉ (#185)

**Statut : prototype sur Opalisse, en essai public.** Ce standard ne devient obligatoire pour les nouvelles espèces qu'après l'avis positif
du propriétaire. D'ici là : aucune autre espèce générée, aucune publication d'espèce bloquée.

## Principe
L'illustration validée reste la référence et le repli. L'IA **modifie** cette image (elle ne redessine pas l'espèce) et
l'assemblage ne reprend de sa sortie que la zone utile (yeux, pattes) : ailleurs, ce sont les pixels d'origine.

## Actifs par espèce
| Élément | Règle |
|---|---|
| Poses | 3 images IA : `blink`, `walk-a`, `walk-b` (une par appel, 2 essais max, ≈ 0,08 USD chacune) |
| Repos | 2 cases (origine, yeux clos), cycle ≈ 6,5 s ; respiration 2 % en CSS, sans image |
| Marche | 3 cases (origine, a, b) jouées a · origine · b · origine, 720 ms |
| Planche | WebP, cases 256 × 256, même ligne de sol, ≤ 90 Ko, nom = empreinte du contenu |
| Orientation | `facing` : côté vers lequel regarde l'illustration (`left` / `right`) |

## Étapes
1. `node tools/creatures/generate-pose.js <espèce> <blink|walk-a|walk-b>` ; regarder chaque pose.
2. Écrire `art/creatures/<espèce>/anim/anim.json` (zones, raccord, décalage au sol, séquences) sur le modèle d'Opalisse.
3. `node tools/creatures/build-anim.js <espèce> --preview <dossier>` : planches + `server/content/creature-anims.json`.
   Refus si une pose touche le bord, si l'image bouge hors zone (écart moyen > 3/255) ou si la planche dépasse 90 Ko.

Une espèce sans quatre pattes (Niviko, espèces volantes) demandera une autre consigne de déplacement (`POSES`).

## Affichage
`public/js/diglingAnim.js`, `DiglingAnim.wrap(img, anim)`, sans cas par espèce. Image fixe si : pas de métadonnées, illustration
changée dans l'atelier, planche en erreur, « réduire les animations », option du joueur. Pause hors écran et onglet caché.

## Interrupteur
Panel → Diglings → Espèces & visuels → « 🎞️ Animations des Diglings » : `off` (retour immédiat aux images fixes),
`test` (défaut : démonstration visuelle ouverte à tous les inscrits, sans posséder l'espèce ; seuls les Diglings de recette sont
aussi animés dans leur fiche), `public` (tous les Diglings illustrés, GO + note).

## Démonstration (GO du propriétaire du 27/12/2026)
Collection → Diglings → « Opalisse prend vie » (TEST). Données : `animDemo` de `GET /api/creatures`, en lecture seule. Aucune
créature créée, aucun appel au serveur depuis la démonstration.

## Expéditions
Le sens de marche appartient à la scène (#186, `.crx-turn` et `server/creatureFacing.js`) ; l'animation ne choisit que la boucle
marche ou repos selon l'étape.
