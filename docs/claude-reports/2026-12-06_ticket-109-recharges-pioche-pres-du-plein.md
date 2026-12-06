# Ticket #109 — Recharges pioche +10/+25/+50 % identiques près du plein — vérifier le prix réellement facturé

Lien : https://github.com/ReC82/Dig/issues/109

## 06/12/2026 — session DIGORCH

### 1. État réel

**Déployé en production (SHA `4925d13`) — en attente de recette.**
Classement : **Bloquant MVP public** (P0 boutique : achat en pièces).

### 2. Diagnostic : le prix était juste, l'affichage était trompeur

Le **tarif en vigueur** (inchangé depuis #71, réglage `refillCoinsPerCharge = 3`) est indexé sur la
profondeur, comme les gains des blocs :

> prix d'une charge = 3 pièces × (1 + 5 % × (profondeur − 1)), arrondi à la pièce supérieure sur le total.

Dans la capture du propriétaire : à **416 m**, une charge coûte 3 × 21,75 = **65,25 pièces**, et
**308 × 65,25 = 20 097 pièces exactement**. Ce n'est pas une surfacturation : c'est le tarif à cette
profondeur (le rapport #71 citait « 3 pièces par charge », c'est-à-dire le prix **à 1 m**).

Les trois cartes étaient identiques parce que la réserve (7 191,x / 7 500) n'avait que **308 charges
entières** de place : chaque formule était plafonnée à cette place et facturée au prorata des charges
réellement livrées (pas de prix plein pour un demi-pack). Le « 309 » visible à l'écran vient de la
fraction de charge en cours de recharge (7 191,4 affiché 7 191) : elle n'était pas facturée.

**Audit des achats passés** (copie en lecture seule de la base de production, supprimée ensuite) :
2 comptes ont acheté des recharges.
- Compte A : 9 821 charges pour 632 494 pièces = 64,4 pièces/charge en moyenne, **inférieur** au tarif
  à sa profondeur actuelle (65,25 à 416 m) → cohérent avec des achats faits un peu moins profond.
- Compte B : 1 250 charges pour 40 500 pièces = **32,4 exactement** = tarif à 197 m (500 + 750 charges,
  soit un +10 % et un +25 % sur 5 000).
Aucune trace de surfacturation → **aucune restitution nécessaire**, aucune pièce modifiée.
Limite : il n'existait pas de journal par achat (seulement des cumuls dans la sauvegarde) ; le contrôle
ajouté ci-dessous comble ce manque pour l'avenir.

### 3. Changements réalisés

- **Boutique (`public/js/main.js`, `public/js/pickaxeCharges.js`)**
  - `PickaxeCharges.refillOffers()` : les formules qui entrent entières dans la réserve gardent leur carte
    (« Recharge +10 % » : +750, « +25 % » : +1 875 sur 7 500) ; celles que la place libre ramène au même
    nombre de charges deviennent **une seule carte « Compléter la réserve »** : « +308 coups pour 20 097
    pièces : réserve pleine (7 500) », avec « Identique pour +10 % · +25 % · +50 % : la réserve est presque
    pleine ». Réserve pleine : une seule carte désactivée.
  - Ligne d'explication du tarif : « Prix actuel : 65,25 pièces par coup à 416 m (il suit la profondeur,
    comme les gains des blocs). Tu ne paies que les coups qui entrent dans la réserve. »
  - **Devis = débit** : le bouton porte le devis affiché ; l'achat recalcule l'offre à l'instant du clic
    (les charges revenues seules entre l'affichage et le clic ne sont pas facturées) et **refuse** si le
    prix a monté (profondeur gagnée par l'Auto-Dig) : rien n'est débité, message « Le prix de la recharge
    a changé… », la boutique montre le nouveau devis.
  - « Compléter » met la réserve exactement au maximum : la fraction (< 1 charge) en cours de recharge
    est offerte ; seules les charges entières sont facturées et comptées. Jamais au-delà du maximum.
  - Inchangés : anti double toucher (1 s), refus si réserve pleine, refus si pièces insuffisantes.
- **Serveur (`server/pickaxeCharges.js`)** — observation seule, comme les autres contrôles #71 :
  colonne **ajoutée** `pickaxe_charge_state.refill_coins` (idempotente, NULL pour l'existant) ; à chaque
  sauvegarde, les pièces dépensées en recharges depuis la précédente sont comparées au tarif : écart
  `refill_overpaid` (au-dessus du tarif à la profondeur sauvegardée = surfacturation, ne doit jamais
  arriver) ou `refill_underpaid` (sous le tarif à 1 m). Visibles dans le panel (Pioche à charges →
  écarts), libellés ajoutés dans `public/admin/admin.js`.
- **Textes** FR/EN/NL/ES + pilote IT (`i18n/it.json`, `public/js/locales/it.js` régénéré).
- **Changelog joueur** : `server/content/changelog/2026-12-06-recharges-pioche-pres-du-plein.json`
  (`fix`, `minor`, lien Boutique, tous) — publié automatiquement 10 min après la mise en service.

### 4. SHA, branche, procédure de test

- Branche `fix/109-recharges-pioche-pres-du-plein` (commits `05534c8`, `4fb6842`), **develop = `4925d13`**.
- `node --test test/pickaxe-charges.test.js` : 4 tests ajoutés (#109) —
  capture 7 191,4/7 500 à 416 m → 1 offre, 308 charges, 20 097 pièces, débit exact, réserve 7 500, 2e achat refusé ;
  0 / 100 / 50 % / 90 % / 99 % / plein / 4 000 sur 7 500, réserve vide et 92 % sur 5 000 (quantités et prix chiffrés) ;
  régénération pendant l'achat (30 s → 3 charges non facturées), prix monté (achat refusé, rien débité), pièces insuffisantes ;
  contrôle serveur au tarif / au-dessus / au-dessous, ancienne sauvegarde sans compteur ignorée, colonne idempotente.
- `npm test` complet : **1301/1301** sur la branche, sur `develop` et sur la release `4925d13`.
- Essai navigateur (serveur de test port 3101, base de test, arrêté) : PC 1280×900, mobile 390×844 et 320×700 :
  réserve presque pleine → 1 carte « Compléter la réserve » ; clic → 632 898 − 20 097 = 612 801 pièces, réserve 7 500 ;
  réserve vide → 3 cartes 750 / 1 875 / 3 750 (48 938 / 122 344 / 244 688 pièces) ; aucune erreur JS.

### 5. Vérifications et impact données

- Migration : ajout d'une colonne nullable dans `pickaxe_charge_state` (table #71), rien d'autre.
- Copie de la base de production démarrée avec la release (port 3122) : santé OK, version `1.0.0+4925d13`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  **identiques** avant/après démarrage ; copie supprimée.
- Aucune donnée joueur modifiée ; aucun tarif modifié (base 5 000 / 10 s, arbres ×1,5 / ×0,9 intacts).
- Non vérifié : multi-onglets réel sur deux appareils (le mécanisme de sauvegarde unique #35 s'applique
  comme avant ; un second onglet voit la réserve pleine et n'a plus rien à acheter).

### 6. Déploiement

- SHA déployé : **`4925d13`** (06/12 11:10), `main` avancé en avance rapide depuis `fea7931`.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-111006-pre-deploy-4925d13.sqlite`.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+4925d13` ;
  journal du service sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep fea7931` + `sudo systemctl restart dig` (pas de
  changement de dépendances ; la colonne ajoutée est ignorée par l'ancienne version).

**Test fonctionnel à faire par le propriétaire (2 étapes)**
1. Réserve presque pleine (comme sur la capture) → Boutique → « Pioche et entretien » : une **seule** carte
   « Compléter la réserve » (« +N coups pour X pièces : réserve pleine (7 500) », « Identique pour +10 % ·
   +25 % · +50 % »). Acheter : les pièces baissent de **X exactement**, la réserve affiche 7 500.
2. Miner quelques centaines de coups puis revenir (réserve sous 90 %) : cartes **+10 % = +750** et
   **+25 % = +1 875** distinctes (la dernière peut être « Compléter » si elle dépasse la place), et la ligne
   « Prix actuel : … pièces par coup à … m ».

### 7. Choix techniques faits seul

- **Pas de changement de prix** : le tarif était correct ; le ticket l'interdit sur simple supposition.
- **Regroupement plutôt que désactivation** des formules redondantes : une carte claire au lieu de trois
  dont deux grisées (option 1 du ticket).
- **Devis affiché = plafond du débit**, recalcul au clic : le joueur ne paie jamais plus que ce qu'il a vu,
  et paie moins si des charges sont revenues entre-temps. Pas de fenêtre de confirmation ajoutée (achat
  rapide conservé, comme avant).
- **Fraction de charge offerte** lors de « Compléter » (< 1 charge, ≤ 9–10 s de recharge) : « réserve
  pleine » est vrai à l'écran sans jamais facturer une charge non reçue.
- **Contrôle serveur en observation** (et non achat côté serveur) : l'économie de pièces reste portée par la
  sauvegarde du jeu comme pour tous les achats en pièces ; un achat entièrement serveur serait un chantier
  d'architecture (voir § 9).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 9. Éléments restant à réaliser

- (Après lancement) Si souhaité : journal par achat de recharge côté serveur (aujourd'hui : cumuls contrôlés
  à chaque sauvegarde) ou achat en pièces entièrement serveur — à rattacher à #49 (audit économie).
- Rien d'autre dans le périmètre.
