# Ticket #208 — Rayon Pioche compact : recharge immédiate visible, améliorations lisibles

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `3c70a96` · en attente de recette du propriétaire

- Ticket : [#208](https://github.com/ReC82/Dig/issues/208) — [P2][UX Boutique] · classement : **Après lancement**
- Déjà livré : le bouton recharge du minage ouvre le rayon Pioche (#195) → Cette session : la recharge en pièces passe en premier, avec confirmation, et le rayon devient compact.

## 1. Résultat

- **Réserve** : charges actuelles et maximum, barre, « Pleine dans 3 h 15 min · +1 coup / 8 s », puis une seule phrase. Les règles (1 dégât à vide, Auto-Dig, durée totale, calcul du prix) sont derrière le « ? ».
- **Recharger maintenant** : coups ajoutés, prix total exact et bouton « Compléter la réserve ». Quand la réserve est assez vide, les formules existantes +10, +25 et +50 % s'affichent. S'il manque des pièces, le montant manquant est écrit. Réserve pleine : bouton indisponible.
- **Confirmation avant de payer** (nouvelle, il n'y en avait pas en pièces) : coups ajoutés, prix, pièces restantes. Le prix est recalculé à la validation :
  - la réserve s'est rechargée seule entre-temps : tu paies moins ;
  - le prix a monté : rien n'est débité, le nouveau prix est à confirmer.
- **Améliorations permanentes** : deux lignes avec niveau, effet actuel → prochain, prix en gemmes, gemmes manquantes ou « Niveau maximum ».
- **Accès depuis le minage** : la recharge est toujours entière à l'écran à l'ouverture, même à 320 px avec un bonus actif. Rien n'est acheté.
- **Barre des rayons** : elle ne défile plus sur le côté. Sur téléphone, une icône par rayon et le nom du rayon choisi dans le titre. Cette correction était attribuée à #208 dans l'inventaire de #211 ; elle concerne toute la Boutique, sans changer l'ordre ni le contenu des rayons.
- **Trois icônes illustrées** : pile, chronomètre et pioche à l'éclair remplacent 🔋 ⏱ ⚡.

Prix, quantités, règles de réserve et niveaux : inchangés.

![Rayon Pioche à 320 px (français, puis néerlandais avec pioche vide) et 390 px](img/ticket-208/rayon-pioche-320-390.png)

Fichiers : `public/js/main.js`, `public/css/style.css`, `public/js/i18n.js`, `i18n/it.json`, `art/ui-icons/`.

## 2. SHA et procédure de test

- Branche `feature/208-rayon-pioche-compact` · `develop` : `3c70a96`
- `node --test test/pickaxe-shop-208.test.js` (8 tests) ; navigateur : `test/e2e/pickaxe-shop-208.e2e.js` (serveur de test, port 3101).

## 3. Vérifications

- **Tests locaux** : profil STANDARD, 130/313 fichiers, **1082/1082 verts** en 5 min 52 s (arbre `93e40d69dc71`) ; preuve réutilisée pour `develop` et la release (arbre identique). Un premier passage avait 1 échec : un test de #145 cherchait l'ancien texte de la boutique. Il vérifie maintenant le même seuil dans le nouveau texte.
- **GitHub Actions** : branche `087d37a` success, suite complète (https://github.com/ReC82/Dig/actions/runs/52174996455) ; `develop` `3c70a96` success (https://github.com/ReC82/Dig/actions/runs/52175691767) et `main` `3c70a96` success (https://github.com/ReC82/Dig/actions/runs/52175946082), qui réutilisent la preuve de la branche (même contenu).
- **Navigateur (Chromium)** : tout vert à 320 (FR, EN, NL, ES, IT), 390 (FR, NL) et PC (FR). Réserve partielle, vide et pleine, manque de pièces et de gemmes, niveau maximum, annulation, double toucher, recharge naturelle et hausse de prix pendant la confirmation, bouton Retour.
- **Copie de la base de production** : démarrage correct, `quick_check` ok, comptes, sauvegardes, classements, saisons, ligues et suivi des clics identiques. Seuls ajouts : les trois icônes et leur journal. Copie supprimée.
- **Non vérifié** : téléphone réel ; deux appareils ouverts en même temps (la règle existante de session unique n'a pas été modifiée ni rejouée).

## 4. Recette UX

- U1–U16 : tenus pour le rayon Pioche. Boutons d'au moins 44 px de haut ; les onglets des rayons font environ 39 px de large à 320 px pour tenir sur une ligne.
- U13 : tenu, aucun placeholder dans le rayon hormis les emoji 🪙 et 💎 des prix. U14 : barre animée, coupée en mouvement réduit ; aucune animation ajoutée à l'achat.
- **Changelog joueur** : `2026-12-27-rayon-pioche-compact` (✨, mineure). **Onglet Bientôt** : rien à ajouter, la fonction était déjà active.
- **Drapeaux** : aucun changé (36 lignes, 0 restreinte).

## 5. API IA

3 images `gpt-image-2.5-sunburst`, un essai chacune : 0,08 USD l'une, **0,25 USD** au total (estimation). Total Dig de décembre : 30,54 USD estimés.
Autorisation générale images (#154). Aucun refus de crédits.

## 6. Déploiement

- `0072ba8` → **`3c70a96`** le 27/12 à 22:43 par `scripts/deploy.sh`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-224335-pre-deploy-3c70a96.sqlite`.
- Après : 200 et `1.0.0+3c70a96` sur les deux domaines, journal sans erreur, `quick_check` ok, données joueurs identiques à la sauvegarde.
- **Retour arrière** : revenir à `0072ba8`. Les trois icônes resteraient ; elles se retirent dans l'atelier d'icônes.

**Test à faire par le propriétaire (2 min)** : recharger la page → Dig → toucher les flèches de recharge → la recharge est visible sans défiler → « Compléter la réserve » → vérifier coups et prix → « Annuler » : rien n'est débité → Retour.

## 7. Choix techniques

- Confirmation ajoutée sur toutes les recharges en pièces, car le ticket la demande si elle est absente : un toucher de plus par achat.
- Quantité et prix suivent la recharge naturelle chaque seconde sans remplacer le bouton, pour ne pas perdre un toucher.
- Pièces et gemmes sur une seule ligne dans ce rayon, sans leurs noms à l'écran (gardés pour les lecteurs d'écran), pour remonter la recharge.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste à réaliser

Rien dans ce ticket.

## 10. Nettoyage (#138)

**Nettoyage fin de ticket #208** : 3 élément(s) supprimé(s) (297.3 Mo) · libre 21.52 Go → 21.81 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-208-Zrt6ld (6.0 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-208/server/data/test-208.sqlite (2.8 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-3c70a96 (288.5 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-208 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree du ticket : supprimé après intégration de ce rapport
