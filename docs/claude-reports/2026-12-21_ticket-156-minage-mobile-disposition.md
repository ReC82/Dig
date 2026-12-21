# Ticket #156 — [P1] Minage mobile — stabiliser disposition dégâts et récompense entre blocs

Lien : https://github.com/ReC82/Dig/issues/156 — session du 21/12/2026.

## 1. État réel

**Déployé en production (SHA `e3a25b9`) — en attente de recette** du propriétaire sur téléphone.

## 2. Problème constaté (reproduit avant correction)

Captures du propriétaire (21/12 11:04) : grès « 633,90 (+595,90) » → les deux indicateurs côte à côte ;
granite « 1 334,11 (+1 254,11) » → la ligne des pièces passe à la ligne et le bouton « Doubler la récompense »
descend. Cause : les deux pastilles étaient en `flex-wrap: wrap` ; leur largeur dépendait du montant, de la langue et
des repères de bonus (⚡🎁✨), donc la hauteur de la zone changeait d'un bloc à l'autre.

Mesure avant correction (position du bouton par rapport au bloc, 7 scénarios de valeurs, sonde navigateur) :
le bouton sautait de 38 à 43 px dans **15 combinaisons sur 16** (320/360/390/PC × FR/EN/NL/ES).
Deuxième source de saut trouvée en jeu réel : la jauge de pioche grandissait de 11 px quand elle quittait « pleine »
(apparition du bouton « Recharger »).

## 3. Correction (affichage seulement — aucun calcul modifié)

- **Grille fixe** (`public/css/style.css`) : `#block-reward` a une hauteur réservée (34 px) ; `.blk-lines` est une
  grille `minmax(0, 2fr) minmax(0, 3fr)` (dégâts / pièces) ; chaque pastille a une hauteur fixe, une seule ligne,
  `overflow: hidden`. L'icône et la **valeur ne rétrécissent jamais** ; l'unité, le gain et les repères cèdent la
  place en dernier recours (points de suspension). **Sous 360 px** : deux rangées fixes (72 px réservés, unités
  visibles). Cellule étroite (< 200 px, *container query*) : l'unité « / coup », « / bloc » est masquée — même règle
  quelle que soit la valeur.
- **Montants courts** (`public/js/hudSheets.js`, `blockLinesHtml`) : pièces du bloc exactes jusqu'à **9 999,99**
  (le cas granite 1 334,11 reste exact), gain exact sous **1 000** (+1 254,11 → « +1,25K »), au-delà format compact
  tronqué de la barre du haut (#113 : 12K, 1,68M) ; dégâts exacts sous 1 000. **Valeur exacte** dans l'infobulle de
  chaque pastille et dans la fiche « Détail du bloc » (inchangée, s'ouvre en touchant la ligne).
- **Toujours deux cellules** (bloc sans pièces : cellule vide réservée ; coffre : « Contenu aléatoire » sur une ligne).
- **Bloc festif (#103)** : repère 🎄 dans la ligne des pièces ; la phrase « Bloc festif : casse-le toi-même… » est
  affichée **sous** le bouton « Doubler » (`#festive-hint`, `public/index.html`, `public/js/main.js`) : elle ne
  décale plus rien au-dessus du bouton.
- **Jauge de pioche** : hauteur du bouton « Recharger » réservée (`.pick-charges-row { min-height: 24px }`).
- **Changelog joueur** : `server/content/changelog/2026-12-21-minage-lignes-stables.json` (`fix`, `minor`, `all`,
  lien `dig`, FR/EN/NL/ES). Pas d'annonce Bientôt (correction de bug, rien d'annoncé à remplacer).

## 4. SHA et procédure de test

- Branche `fix/156-minage-mobile-layout`, commit `b1b8a5b` ; **develop `e3a25b9`** (fusion `--no-ff`).
- Tests automatisés : `node --test test/block-lines-layout-156.test.js` (8 tests : seuils exact/compact, infobulle
  exacte, deux cellules, coffre, festif, CSS grille/hauteur/360 px/container query, jauge, FR/EN/NL/ES) ;
  `test/chest-shop-odds.test.js` mis à jour (l'ancienne règle #133 « flex-wrap, jamais tronqué » est remplacée par
  la règle #156 « grille fixe, valeur jamais rétrécie »).
- Sonde navigateur (serveur de test port 3101, base `test-156.sqlite`) : 320×640, 360×740, 390×844, 1280×900 ×
  FR/EN/NL/ES × 8 scénarios (38 pièces sans bonus, coffre, bloc festif, 600 + boost, 1 390 + boost + bonus du jour,
  9 998, 237K, 225M avec dégâts 9 990) → **bouton immobile dans les 16 combinaisons**, aucune valeur coupée, aucun
  débordement horizontal, aucun gain/repère coupé.
- Jeu réel (clics sur le bloc, pioche à charges active) : 15 blocs à 390 px et 11 blocs à 320 px → **une seule
  position** du bouton (avant la correction de la jauge : 2 positions).

## 5. Vérifications, limites, données joueurs

- Aucun calcul touché : le montant crédité reste `BlockTrace` (tests #133 verts) ; aucun appel serveur ajouté ;
  aucune migration ; aucune donnée joueur modifiée.
- Limites connues (hors périmètre, signalées) : la barre du boost ⚡ / bonus du jour en haut de l'écran décale toute
  la vue **quand elle apparaît** (activation d'un boost, pas un changement de bloc) ; la pioche **en panne** ajoute une
  ligne de détail sous la jauge (changement d'état rare, voulu par #145). À 320×640, le bouton « Doubler » est sous la
  ligne de flottaison (déjà le cas avant dès que les lignes passaient à la ligne) : la vue défile.

## 6. Déploiement

- SHA déployé **`e3a25b9`** (avant : `d0c9462`), le 21/12/2026 à 12:05 (Bruxelles), par `scripts/deploy.sh` de la release.
- Tests : local `npm test` 1796/1796 (branche) ; release `e3a25b9` sans fichier de clé IA (`HOME` temporaire)
  1796/1796 ; **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/50784099496 → `success`.
- Copie de la base de production démarrée sur la release (port 3122) : `/health` ok, `/api/version` = `1.0.0+e3a25b9`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques ;
  copie supprimée.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261221-120502-pre-deploy-e3a25b9.sqlite`.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+e3a25b9` ; journal sans
  erreur ; `pragma quick_check` = ok ; empreintes de la base = sauvegarde pré-déploiement ; `style.css` servi contient
  la nouvelle grille. Pas d'essai en jeu sur la production (écran d'accès pour un visiteur anonyme) : la recette
  visuelle a été faite sur le serveur de test (section 4).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep d0c9462` + `sudo systemctl restart dig` (aucune migration,
  `package-lock.json` inchangé).
- Changelog joueur publié automatiquement 10 min après la mise en service.

**Test fonctionnel à faire par le propriétaire (téléphone)** :
1. Ouvrir la Mine sur téléphone, casser une dizaine de blocs de natures différentes (grès, granite…).
   Attendu : les lignes ⚔️ et 💰 restent sur **une seule rangée** et le bouton « Doubler la récompense » **ne bouge
   plus** d'un bloc à l'autre ; un montant ≥ 10 000 s'affiche en court (ex. 12K), un gain ≥ 1 000 aussi (+1,25K).
2. Toucher la ligne 💰 : la fiche « Détail du bloc » donne le montant exact (inchangé).
3. Sur un bloc festif 🎄 : repère 🎄 dans la ligne des pièces, phrase d'explication sous le bouton « Doubler ».
4. Changer de langue (EN/NL/ES) : même disposition.

Classement : **Après lancement** (confort mobile, P1) — sans risque sur les données.

## 7. Choix techniques faits seul

- Colonnes 2/5 – 3/5 plutôt que 50/50 : la ligne des pièces porte plus d'informations que celle des dégâts.
- Seuils exact → compact (10 000 pour la valeur, 1 000 pour le gain) : garde exacts les montants des captures
  (1 334,11) tout en garantissant la place ; format compact = celui déjà validé pour la barre du haut (#113).
- Unité masquée par *container query* (largeur de cellule), jamais selon la valeur : la disposition reste fixe.
- Indication festive déplacée sous le bouton plutôt que réserver une ligne vide pour tous les blocs.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Si tu préfères garder les unités « / coup », « / bloc » sur téléphone, ou
d'autres seuils de format court, un commentaire suffit.)

## 9. Reste à faire

Rien pour ce ticket. Suggestions (non faites) : réserver la place de la barre du boost en haut de la Mine ; revoir la
hauteur de la Mine à 320×640 pour remonter le bouton « Doubler » au-dessus de la ligne de flottaison.

## Recette UX (docs/UX-MOBILE.md)

Tenus : actions visibles et fixes (U-stabilité), une seule ligne par indicateur, valeur jamais coupée, aucun
débordement horizontal, mêmes règles 4 langues, détail exact derrière un toucher (pas de texte long par défaut),
zones tactiles 34 px de haut sur toute la largeur de cellule (comme avant : 32 px). Non tenu (préexistant) : bouton
« Doubler » sous la ligne de flottaison à 320×640. Captures revues : 390 FR (grès, 9 998, festif), 390 ES, 320 FR
(deux rangées), 360 coffre, PC 237K.

## API IA

Aucun appel IA.
