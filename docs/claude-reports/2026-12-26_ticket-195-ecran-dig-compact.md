# Ticket #195 — [P2][UX Minage] Écran Dig compact : barres intégrées, raccourcis lisibles, bonus en un seul accès

https://github.com/ReC82/Dig/issues/195 · Session DIGORCH du 26/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`d3f9e6e`, 26/12/2026 23:51), en attente de ta recette.**
Classement : **Après lancement**.

## Résultat
La zone sous le bloc passe de 254 à **184 px** à 390 px et sur PC, et de 294 à **184 px** à 320 px. À 320 × 640, tout tient maintenant au-dessus de la barre du bas (hors bandeau « Bonus ×2 actif »).

| Élément | Avant | Maintenant |
|---|---|---|
| PV | barre fine, texte dessous | barre épaisse avec « 1128 / 1660 PV » dedans |
| Rage | petite jauge, texte à côté, potion, bouton ⓘ | barre large avec « Rage 17 % » dedans ; toucher la barre ouvre l'explication ; potion ronde avec badge |
| Charges | barre fine, texte, bouton « Recharger » | barre large avec « 13 347 / 16 250 · +1/8 s » ; bouton rond à flèches |
| Dégâts et pièces | deux pastilles avec total, gain et emojis | « Pioche 23,6 » et « Récompense 73K » : totaux réels seulement |
| Bonus | caché derrière les pastilles | un bouton « Bonus » (flèche), verte dès qu'un bonus est actif |
| Doubler la récompense | gros bouton texte | télé ronde avec badge « ×2 », ou le temps d'attente |
| Duel | épées croisées, sans libellé sur téléphone | deux mineurs face à face, libellé « Duel » toujours visible |
| Nom et rareté | sur une ligne | nom puis rareté dessous ; un nom long passe sur deux lignes sans décaler le bloc |

Le bloc est à peine réduit : 170 → 160 px à 390 px, 180 → 172 px sur PC, inchangé à 320 px.

![320 avant et après, 390 avant et après, Rage pleine, explication du ×2](img/2026-12-26_ticket-195-minage-compact.webp)

**Les valeurs affichées sont bien des totaux.** Dégâts et pièces viennent du même calcul que la fiche « Détail du bloc » (#133). La base et chaque bonus restent dans cette fiche, onglets Pioche et Pièces (#174).

**Rien ne part au premier toucher** : la télé ouvre d'abord une explication, et seul « Regarder » lance la pub simulée. La potion ouvre son menu, la recharge ouvre la Boutique.

**Inchangé** : dégâts, PV, coûts, durées, gains, règles de la Rage, délai et durée du ×2.

Fichiers : `public/index.html`, `public/css/style.css`, `pvp.css`, `rage-test.css`, `public/js/main.js`, `rage.js`, `hudSheets.js`, `pvp.js`, textes (FR, EN, NL, ES, IT), `server/uiIcons.js`, `art/ui-icons/`.

## Vérifications
- **Tests locaux** : profil CRITIQUE (registre des icônes du serveur et journal de coût ajoutés), 294/294 fichiers, 2258/2258 verts en 14 min 55 s, arbre `d99e45781c1b`. Preuve réutilisée pour `develop` et la release, au contenu identique. Un premier passage avait 1 échec sur 2258 : un test cherchait une ligne de code réécrite. Il vérifie maintenant aussi le comportement (aucun bouton de potion sans accès).
- **GitHub Actions** : branche `bfde5e6` success (https://github.com/ReC82/Dig/actions/runs/52018851037) ; develop `d3f9e6e` success (https://github.com/ReC82/Dig/actions/runs/52020532991) ; main `d3f9e6e` : success (https://github.com/ReC82/Dig/actions/runs/52020810980).
- **En production** : page chargée en visiteur à 390 px et sur PC, sans erreur, fiche « Bonus » ouverte, icône Duel appliquée. La Rage et le Duel demandent un compte : vus seulement sur le serveur de test.
- **Parcours Chromium** : nouveau `mine-compact-195` vert sur 9 combinaisons (320 et 390 en FR/EN/NL/ES, PC en FR) : boutons ≥ 44 px, aucun texte coupé, rien sur le bloc, aucun coup ni dépense en touchant les boutons. Il simule les réponses du serveur pour la Rage et les charges. `rage-166` (vrai maintien de 3 s), `rage-potions-test-166` et `block-detail-133` (147/147) sont verts aussi.
- **Contraste** : texte blanc à 4,5 au moins sur chaque couleur de barre et sur le fond vide (test automatique).
- **Parcours adapté mais non rejoué** : `beta-first-minute` (un toucher de plus avant la pub).
- **Non vérifié** : téléphone réel, VoiceOver et TalkBack.

Pour rejouer : `node --test test/mine-compact-195.test.js` ; parcours : en-tête de `test/e2e/mine-compact-195.e2e.js`.

## Déploiement
- Branche `feature/195-ecran-dig-compact`, SHA `develop` et déployé : **`d3f9e6e`**. Version servie : `1.0.0+d3f9e6e` sur les deux domaines.
- Aucune migration. Copie de la base démarrée sur la release : données identiques avant et après. Après déploiement : données joueurs identiques à la sauvegarde, contrôle de la base correct, aucune erreur au journal. Seul ajout : l'icône Duel dans l'atelier d'icônes.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-235140-pre-deploy-d3f9e6e.sqlite`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep f974e99` puis `sudo systemctl restart dig`. Pour l'icône Duel seule : panel → Atelier d'icônes → « Revenir au pictogramme d'origine ».

## Test à faire dans le jeu (3 min, sur téléphone)
1. Recharger la page et miner quelques blocs : PV, Rage et charges se lisent dans leurs barres, et rien ne bouge d'un bloc à l'autre.
2. Toucher la barre de Rage : l'explication s'ouvre. Toucher ailleurs la ferme.
3. Toucher « Bonus » : la fiche s'ouvre sur Pioche. Vérifier que le total est celui affiché sous le bloc, puis regarder l'onglet Pièces.
4. Toucher la télé ×2 : l'explication s'affiche, rien ne se lance. « Regarder » lance la pub simulée, puis le badge montre l'attente.
5. Toucher les flèches de recharge : la Boutique s'ouvre au rayon Pioche, sans achat.

## Choix faits seul
- **« Bonus » à côté des totaux, pas sous le Journal** : à 320 px, il aurait touché l'icône des runes.
- **« Pioche » et « Récompense » restent touchables** : ils ouvrent directement leur onglet, comme les anciennes pastilles.
- **Explication avant la pub** : un toucher de plus, mais une icône seule ne dit pas ce qu'elle lance.
- **Icône de pioche réutilisée** (celle de l'amélioration), sans nouvelle image.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Suivi
- **Changelog joueur** : `2026-12-26-ecran-de-minage-compact` (nouveauté, mineure).
- **Bientôt** : aucune annonce, amélioration livrée directement.
- **Points « nouveau »** : aucun, pas de nouvelle zone de jeu. **Drapeaux** : aucun changé.
- **API IA** : 1 image (`gpt-image-2.5-sunburst`, icône Duel, premier essai) pour 0,0825 USD, et 1 appel texte (`gpt-6-luna`, 6 textes italiens) pour 0,0002 USD. Estimations. Total de décembre selon `ai-usage.js` : 28,49 USD.
- **Recette UX** : zones tactiles, contraste, densité, absence de texte coupé et stabilité tenus sur captures 320, 390 et PC. Visuels de jeu (U13) : Duel illustré, le Journal garde son emoji 📜. Animations (U14) : barres animées, mouvement réduit respecté. Deux défauts de l'audit `UX-MOBILE.md` corrigés : rareté coupée à 320 px, bouton Journal trop petit.
- **Nettoyage (#138)** : dossier de session (17,8 Mo) et base de test (2,8 Mo) supprimés, worktrees du ticket et de la release retirés ; 0 échec.

## Reste à faire
Rien dans ce ticket. L'image du Journal peut rejoindre le rattrapage graphique (#167).
