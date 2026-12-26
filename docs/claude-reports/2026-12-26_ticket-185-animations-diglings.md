# Ticket #185 — [P1][Diglings] Prototype d'animations de créatures

https://github.com/ReC82/Dig/issues/185 · Session DIGORCH du 26/12/2026

## État réel
**Bloqué — développé et poussé sur la branche, NI intégré dans `develop` NI déployé : la suite locale complète a un test en échec par dépassement de délai.** Classement : **Après lancement** (visuel, non bloquant pour le MVP).

## Résultat
Sur la branche, Opalisse, ton Digling de recette, est animée : elle respire, cligne des yeux et marche. Une fois en ligne, personne
d'autre ne verrait de changement. **Rien n'est encore visible en jeu** ; les deux aperçus ci-dessous donnent déjà le rendu.

| Repos | Marche |
|---|---|
| ![Repos](img/2026-12-26_ticket-185-idle.webp) | ![Marche](img/2026-12-26_ticket-185-walk.webp) |

(L'aperçu « Repos » ci-dessus ne montre que le clignement ; la respiration se voit en jeu.)

- **Fiche d'Opalisse** : le portrait vit ; un volet fermé « 🎞️ Prototype d'animation » compare image fixe, repos et marche,
  avec une case « Animer mes Diglings sur cet appareil ».
- **Expédition d'Opalisse** : elle marche à l'aller et au retour, **tête vers sa destination**, et reste au repos pendant la
  fouille. Les autres Diglings gardent l'ancien affichage : leur marche à reculons reste à corriger dans #186.
- **Panel** → Diglings → Espèces & visuels → « 🎞️ Animations des Diglings » : désactivées / prototype / tous (GO + note).

## Comment l'identité est préservée
L'IA a modifié ton illustration validée au lieu de redessiner l'espèce. L'assemblage ne garde de ses images que les yeux et les
pattes ; tout le reste vient de l'original, donc les écailles ne scintillent pas. L'image fixe d'origine n'est pas modifiée et
reste le repli automatique.

## Comparatif des méthodes
| Méthode | Rendu | Coût par espèce | Poids |
|---|---|---|---|
| Transformation CSS seule | L'image gonfle et sautille, regard figé | 0 | 0 |
| Images IA complètes, sans assemblage | Bonnes poses, mais le corps diffère de l'original d'une image à l'autre | ≈ 0,24 USD | non mesuré |
| **Retenue** : poses IA limitées aux yeux et aux pattes + respiration CSS | Vivant et stable | ≈ 0,24 USD | 25 Ko (repos) + 36 Ko (marche) |

La planche de marche n'est chargée que si une marche s'affiche. L'illustration fixe seule pèse 15 Ko.

## Performance
24 Diglings animés visibles ensemble : 24,5 % d'occupation du fil principal, contre 11,9 % en images fixes (une mesure de 5 s
chacune, Chromium sans carte graphique sur le serveur). **Non mesuré sur un vrai téléphone** : ni batterie, ni chauffe.
Les animations s'arrêtent hors écran et sont prévues pour s'arrêter onglet caché (ce second cas n'a pas été testé).

## Fichiers
- Affichage : `public/js/diglingAnim.js` (composant commun), `public/js/creatures.js`, `public/css/creatures.css`.
- Serveur : `server/diglingAnim.js`, `server/content/creature-anims.json`, réglage `anim.mode` dans `server/creatures.js`.
- Outils : `tools/creatures/generate-pose.js`, `tools/creatures/build-anim.js` ; sources dans `art/creatures/opalisse/anim/`.
- Standard proposé : `docs/CREATURE-ANIMATION.md`. Aucune migration, aucune statistique, aucun drop ni incubation touchés.

## Vérifications
- **Suite locale complète** (`validate.js`, CRITIQUE, 267 fichiers, 14 min 50 s, arbre `5a945701926b`) : **ROUGE**, 1990/1991.
  Seul échec : `test/season-rotation.test.js`, arrêté à la limite de 120 s, sans assertion fausse. Aucune preuve enregistrée.
  - Ce test simule 30 000 minutes et sature un cœur : 80 s relevées dans #190, 75,5 s lancé seul dans cette session.
  - Pendant son passage, j'ai lancé un `npm ci` (dossier de release) : cause la plus probable du dépassement, non prouvée.
  - Le ticket ne modifie aucun code de saison. Lancé seul pour diagnostic, le fichier passe 11/11 ; ce passage n'est **pas** compté comme preuve.
- **GitHub Actions** : suite complète verte sur le même commit `361fda9` : https://github.com/ReC82/Dig/actions/runs/51875184005
- Test unitaire `test/digling-anim-185.test.js` : 5/5.
- Parcours Chromium `test/e2e/digling-anim-185.e2e.js` : 15/15 (portée, option statique, animations réduites, hors écran, sens
  de marche aller et retour, planche indisponible, aucune erreur JavaScript, 320 / 390 / PC sans débordement).

## Déploiement
Non déployé. Production inchangée : `72ac8c0`. La consigne n'admet de second passage que pour le test `rate-limit` ; tout autre
échec bloque le déploiement, et un test rouge ne se relance pas jusqu'au vert. `develop` et `main` n'ont pas été touchés.
La copie de base et la sauvegarde pré-déploiement n'ont donc pas été faites. Branche `feature/185-digling-animations`, code `361fda9`.
Retour arrière une fois en ligne : panel → Animations « désactivées », sans redéploiement.

## Test à faire en jeu (après déploiement)
1. Collection → 🎒 Inventaire → 🦎 Diglings → **Opalisse** : regarder le portrait une dizaine de secondes (respiration, clignements).
2. Ouvrir « 🎞️ Prototype d'animation » : comparer les trois vignettes ; décocher la case → images fixes, recocher → animation.
3. Envoyer Opalisse en exploration : elle marche tête en avant au départ, et au retour (3 dernières minutes sur 30).
4. Vérifier qu'un autre Digling (Niviko) n'a pas changé.

## Recette UX
Captures relues : 320, 390 et PC, plus les scènes d'expédition. Volet fermé par défaut, libellés courts, case de 44 px.
U13 : visuel tiré de l'illustration validée. U14 : animation courte, sans flash, mouvement réduit respecté.
Captures : `img/2026-12-26_ticket-185-demo-320.jpg`, `-demo-390.jpg`, `-demo-pc.jpg`, `-aller.jpg`, `-retour.jpg`.

## API IA
3 appels `gpt-image-2.5-sunburst` (un par pose, premier essai retenu) : **0,244 USD** estimés, journaux commun et `anim-185.jsonl`,
provenance dans `art/creatures/opalisse/anim/generation.json`.

## Choix faits seul
- **Opalisse** : déjà éclose sur ton compte, seule espèce que tu peux juger immédiatement dans la fiche et en expédition.
- **Portée « recette »** par défaut : le ticket réserve l'extension à ta décision. Restriction inscrite dans `beta-flags-audit.js`.
- **Changelog et Bientôt** : aucune entrée, rien n'est visible des joueurs et la suite n'est pas décidée.
- Éclosion et vignettes de la carte du village laissées fixes pour ce premier jet.

## Décisions demandées
1. **Autorises-tu une nouvelle validation locale complète, sans autre travail en parallèle, puis le déploiement si elle est verte ?**
   a) oui (**recommandé** : CI verte sur le même commit) ; b) non : traiter d'abord la lenteur de `season-rotation`.
2. **Le rendu te convient-il ?** a) oui : le standard devient une condition de création des nouvelles espèces, avec rattrapage
   progressif des anciennes dans un ticket séparé (12 autres espèces illustrées, ≈ 3 USD) ; b) à retoucher : dis quoi (rythme,
   amplitude, clignement, marche) ; c) non : on garde les images fixes. **Recommandation : a**, après essai sur ton téléphone.

## Reste à faire
Validation verte, intégration, copie de base, déploiement. Séparément : `season-rotation` est trop proche de sa limite de 120 s et
peut bloquer d'autres tickets (à alléger, ou limite à relever ; non modifié ici, hors périmètre). Puis, selon ta réponse :
Autres espèces ; consigne de déplacement propre aux espèces sans quatre pattes ; orientation des Diglings non animés et paysage
défilant (#186) ; reprise du comparatif dans la galerie privée (#178).

## Nettoyage
Dossier de session `/tmp/dig-session-185-*` (9,4 Mo) supprimé en fin de session. Dossier de release retiré. Conservé : le worktree
du ticket, nécessaire à la reprise. Serveur de test arrêté.
