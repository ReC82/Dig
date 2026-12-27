# Ticket #207 — Rage naturelle : jauge plus rapide et impulsion à chaque 1 %

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `0072ba8` · en attente de recette du propriétaire

- Ticket : [#207](https://github.com/ReC82/Dig/issues/207) — [P2][Minage] · classement : **Après lancement**
- Déjà livré : Rage naturelle publique (#166) et jauge avec son texte dedans (#195) → Cette session : remplissage en 400 frappes au lieu de 500, et lueur brève sur la barre à chaque pour cent gagné.

## 1. Résultat

**Audit d'abord : pas de régression.** Le seuil effectif en production était bien de 500 frappes (valeur d'origine, jamais modifiée au panel). Pour les
deux comptes qui ont une jauge, toutes les frappes déclarées par le jeu ont été créditées par le serveur. Le chiffre était déjà mis à jour à chaque
pour cent depuis #195. L'impression de lenteur vient donc du seuil et de l'absence de signal. À savoir aussi, inchangé : les coups d'une pioche
émoussée, les coups gratuits de la « pioche économe » et les coups trop rapides ou suspects ne remplissent pas la jauge.

| | Avant | Maintenant |
|---|---|---|
| Frappes pour remplir la jauge | 500 | **400** |
| Frappes par pour cent | 5 | **4** |
| Durée de Rage, maintien, gains, classement, œufs, potions | — | inchangés |

- **Jauges acquises gardées.** La jauge est stockée en frappes ; aucune n'est réécrite. 308 frappes passent de 61 % à 77 %. Au-delà de 400, elle est prête.
- **Appliqué une seule fois** au démarrage (`issue207-rage-threshold-minus-20-2026-12-27`). Un réglage fait ensuite au panel est respecté, et une Rage
  coupée reste coupée. Pour changer : panel → Consommables → Rage & potions → « Seuil de la jauge (frappes) ».
- **Impulsion de 200 ms** à chaque pour cent réellement gagné : front de remplissage lumineux, liseré orange, chiffre qui s'éclaire. Seules
  l'opacité et la couleur changent : rien ne bouge. Plusieurs points d'un coup donnent une seule impulsion, un peu plus vive.
- **Aucune impulsion** à l'ouverture, après F5, à valeur égale, à la baisse, pendant une Rage, page cachée ou en mouvement réduit. Aucune requête en plus.
- **À 100 %** : une dernière impulsion, puis l'état fixe existant avec « Activer la rage ».
- Correctif lié : une page ouverte suit maintenant un changement de seuil à la sauvegarde suivante, sans rechargement.

Fichiers : `server/rage.js`, `server/index.js`, `public/js/rage.js`, `public/css/style.css`.

## 2. Simulation 500 → 400

`tools/balance/rage-207-sim.js` : catalogue publié, probabilités et résistance de chaque profondeur, dégâts d'un profil typique. Une Rage détruit
6 blocs en moyenne constatée (47 blocs pour 8 Rages en production) et 9 au maximum pratique. Le premier tableau suppose un minage sans pause.

| Profondeur (dégâts) | Coups/bloc | Coups/s | Rages/h 500 → 400 | Blocs/h, 6 par Rage | Écart | Blocs/h, 9 par Rage | Écart |
|---|---|---|---|---|---|---|---|
| 60 m (9) | 25,7 | 3 | 18,3 → 22,0 | 466 → 476 | +2,0 % | 521 → 542 | +3,9 % |
| 60 m (9) | 25,7 | 5 | 27,7 → 32,7 | 706 → 706 | +0,1 % | 789 → 805 | +2,0 % |
| 60 m (9) | 25,7 | 7 | 35,5 → 41,3 | 904 → 892 | −1,4 % | 1011 → 1016 | +0,5 % |
| 150 m (11) | 56,2 | 3 | 18,3 → 22,0 | 273 → 289 | +6,0 % | 328 → 355 | +8,4 % |
| 150 m (11) | 56,2 | 5 | 27,7 → 32,7 | 413 → 429 | +4,1 % | 496 → 528 | +6,4 % |
| 150 m (11) | 56,2 | 7 | 35,5 → 41,3 | 529 → 542 | +2,5 % | 635 → 666 | +4,8 % |
| 270 m (13) | 93,0 | 3 | 18,3 → 22,0 | 208 → 227 | +9,0 % | 263 → 293 | +11,4 % |
| 270 m (13) | 93,0 | 5 | 27,7 → 32,7 | 315 → 337 | +7,0 % | 398 → 435 | +9,3 % |
| 270 m (13) | 93,0 | 7 | 35,5 → 41,3 | 404 → 426 | +5,4 % | 510 → 549 | +7,7 % |
| 500 m (18) | 132,5 | 3 | 18,3 → 22,0 | 179 → 199 | +11,1 % | 234 → 265 | +13,3 % |
| 500 m (18) | 132,5 | 5 | 27,7 → 32,7 | 271 → 295 | +9,1 % | 354 → 393 | +11,2 % |
| 500 m (18) | 132,5 | 7 | 35,5 → 41,3 | 347 → 373 | +7,4 % | 453 → 496 | +9,5 % |
| 880 m (23) | 192,5 | 3 | 18,3 → 22,0 | 157 → 178 | +13,1 % | 212 → 244 | +15,0 % |
| 880 m (23) | 192,5 | 5 | 27,7 → 32,7 | 238 → 264 | +11,0 % | 321 → 363 | +12,9 % |
| 880 m (23) | 192,5 | 7 | 35,5 → 41,3 | 305 → 334 | +9,4 % | 412 → 458 | +11,2 % |

| Réserve seule (5 000 charges) | Rages | Blocs par Rage (6) | Blocs totaux à 60 m | à 270 m | à 880 m |
|---|---|---|---|---|---|
| 500 frappes | 10,0 | 60 | 255 | 114 | 86 |
| 400 frappes | 12,5 | 75 | 270 | 129 | 101 |

**Lecture.** L'effet reste modéré : de −1 % à +15 % de blocs par heure. Il est presque nul à faible profondeur et plus net en profondeur, où un bloc
demande beaucoup de coups. Une réserve pleine de 5 000 charges donne 12,5 Rages au lieu de 10. L'écart de classement en faveur des joueurs profonds
augmente donc un peu, sans anomalie : aucun ajustement proposé. **À surveiller** : les destructions par Rage dans le panel.

## 3. SHA et procédure de test

- Branche `feature/207-jauge-rage` · `develop` : `0072ba8`
- `node --test test/rage-gauge-207.test.js` (8 tests) ; navigateur : `test/e2e/rage-gauge-207.e2e.js` (serveur de test, port 3101).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 312/312 fichiers, **2388/2388 verts** en 15 min 13 s (arbre `bbdbdb674526`) ; preuve réutilisée pour `develop` et la release (arbre identique).
- **GitHub Actions** : branche `5ab1336` success (https://github.com/ReC82/Dig/actions/runs/52170363490) ; `develop` `0072ba8` success (https://github.com/ReC82/Dig/actions/runs/52172726228) ; `main` `0072ba8` success (https://github.com/ReC82/Dig/actions/runs/52172733893).
- **Navigateur (Chromium 320 / 390 / PC et mouvement réduit)** : 40/40. Vrais coups sur le bloc : 23 coups = 5 % et 5 impulsions ; F5 et second
  appareil gardent la jauge ; barre au pixel près au même endroit.
- **Non-régression de la vraie Rage** (`rage-166.e2e.js`) : 48/48.
- **Copie de la base de production** : démarrage correct, `quick_check` ok, empreintes identiques sur 13 tables (comptes, sauvegardes, classements, jauges, Rages, potions, Diglings, drapeaux…) ; seule la ligne du seuil est ajoutée. Copie supprimée.
- **Non vérifié** : téléphone réel.

## 5. Recette UX

U1–U16 : tenus pour la zone modifiée. Aucun élément permanent ni texte ajouté, texte blanc lisible, aucun débordement à 320, 390 et PC. U13 : aucun visuel
manquant. U14 : animation courte dans l'élément concerné, mouvement réduit respecté.

![Impulsion à 390 px](img/ticket-207/r207-m390-impulsion.png)

- **API IA** : aucun appel.
- **Changelog joueur** : `2026-12-27-rage-plus-rapide` (✨, mineure). **Onglet Bientôt** : rien à ajouter, la Rage est déjà active.
- **Drapeaux** : aucun changé.

## 6. Déploiement

- `1e2f147` → **`0072ba8`** le 27/12 à 22:16 par `scripts/deploy.sh`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-221631-pre-deploy-0072ba8.sqlite`.
- Après : 200 et `1.0.0+0072ba8` sur les deux domaines, journal sans erreur, `quick_check` ok. Seuil à 400, empreintes identiques à la sauvegarde hors cette ligne.
- **Retour arrière** : remettre 500 au panel suffit pour le barème ; pour le code, revenir à `1e2f147` (le seuil de 400 reste alors réglé).

**Test à faire par le propriétaire (2 min)** : recharger la page → Dig → miner à la main avec une pioche chargée → la barre s'illumine
brièvement à chaque pour cent, soit tous les 4 coups → à 100 %, « Activer la rage » apparaît sans clignoter.

## 7. Choix techniques

- Réduction par décision datée plutôt que par changement de la valeur par défaut : tracée au journal, jamais rejouée.
- Animation déclenchée par le compteur local déjà filtré, puis recalée par le serveur : immédiate au doigt, sans requête.
- Premier recalage après un chargement muet : il remet la jauge à jour, ce n'est pas un gain.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste à réaliser

Rien dans ce ticket. Une page restée ouverte pendant la mise en ligne garde l'ancien seuil et peut plafonner à 80 % jusqu'au rechargement proposé par le bandeau.

## 10. Nettoyage (#138)

**Nettoyage fin de ticket #207** : 4 élément(s) supprimé(s) (296.1 Mo) · libre 21.55 Go → 21.84 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-207-pKAecA (2.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-207/server/data/test-207.sqlite (2.7 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-207/server/data/test-207b.sqlite (2.7 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-0072ba8 (288.3 Mo)
- supprimé (second passage, après intégration du rapport) : worktree /home/ubuntu/dig-worktrees/ticket-207
