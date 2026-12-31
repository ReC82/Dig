# Ticket #263 — Magie du mineur : mana fabriqué et premier sort tracé

**Ticket** : [#263](https://github.com/ReC82/Dig/issues/263) — [P2][Minage/Bêta]

## État réel

**EN LIGNE — TEST GRATUIT (tous)** pour l'essai rapide ; **prototype réel ouvert à ton compte seulement**, comme le demande le ticket (« jamais de publication
globale sans revue de la recette »). Version servie : `0149035`, 31/12/2026 à 06:32. Le ticket reste ouvert, en attente de ta recette.

Déjà livré : rien pour la magie → Cette session : fragment à trouver, Atelier des arcanes, mana, sort « Brèche tellurique » et essai gratuit.

## Ce que tu peux jouer pour de vrai

1. **Dig** : un éclat bleu brille à droite du bloc (150 m déjà atteints) → le toucher → « Ramasser ».
2. **Village → Bâtiments → Atelier des arcanes** : 5 000 pièces, 20 pierre, 10 charbon, emprise 2×2.
3. Dans l'atelier : « Apprendre le sort » (gratuit), puis « Fabriquer » : 500 pièces, 3 charbon, 1 minerai de fer → 5 mana en 15 min réelles.
4. **Dig → bouton ✨** : trace le Z d'un seul geste, ou « Toucher les 4 points » (doigt ou clavier).

Tu dois voir un éclair sur le bloc, le chiffre des dégâts annoncé avant le tracé, −5 mana, puis 45 s de recharge.

Facultatif, essai rapide (environ 1 min, ouvert à tous) : Paramètres → Bêta → Essais rapides → Magie du mineur.

## Règles retenues

| Réglage | Valeur | Raison |
|---|---|---|
| Dégâts | 20 frappes de base, 25 % des PV du bloc au plus | demandé par le ticket |
| Coût du sort, recharge | 5 mana, 45 s | demandé par le ticket |
| Réserve, lot | 20 mana, +5 en 15 min | demandé par le ticket |
| **Pièces par lot** | **500 au lieu de 2 500** | voir la mesure ci-dessous |
| Matériaux par lot | 3 charbon, 1 minerai de fer | environ 27 blocs minés |

Tout se règle au panel : 🏡 Mon village → ⚗️ Alchimie → « ✨ Magie du mineur ».

- **Dégâts fixes** : ni Rage, ni potion, ni souvenir, ni rune, ni bombe ne les augmente. Un seul sort par bloc, jamais de report sur le bloc suivant.
- **Bloc touché = plus un bloc miné à la main** : il donne ses pièces et son matériau, mais ni classement, ni mission de minage, ni œuf, graine ou sceau, même fini
  à la pioche. C'est écrit dans la fenêtre avant de tracer.
- **Protégés** : coffres, gemmes, légendaires, blocs à œuf, festifs ou transformés par une rune. Refus aussi pendant une Rage, un duel ou une vérification anti-bot.
- **Geste raté, annulé, bloc changé pendant le tracé** : aucun mana dépensé.

## Mesure de l'équilibre

`node tools/balance/magic-263-sim.js` (5 coups par seconde, vrais PV et vraie formule) :

| Profondeur, pioche | Dégâts moyens | Part du bloc | Temps gagné | Un lot à 500 pièces vaut |
|---|---|---|---|---|
| 150 m, 11 | 117 | 19,6 % | 2,1 s | 0,2 min de minage |
| 500 m, 23 | 319 | 16,7 % | 2,8 s | 0,1 min |
| 886 m, 23 | 406 | 12,0 % | 3,5 s | 0,1 min |

**Constat à juger en jouant** : le sort fait gagner 2 à 4 s de minage. À 2 500 pièces, un lot coûterait bien plus qu'il ne rapporte ; à 500, il reste un petit
puits à pièces. Si le sort te paraît faible, le levier est « Frappes par sort » (20) au panel, pas la recharge.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 388/388 fichiers, 3107/3107 verts en 21 min 14 s (arbre `8e41a581be73`) ; preuve réutilisée pour `develop` et la release, contenu identique. Une première suite avait signalé six échecs : cinq corrigés dans le code, le sixième est l'inventaire des sources de dégâts, où le sort est maintenant déclaré.
- **GitHub Actions** : branche `6f611b9` [success](https://github.com/ReC82/Dig/actions/runs/52906273593) · develop `0149035` [success](https://github.com/ReC82/Dig/actions/runs/52908887173) · main `0149035` [success](https://github.com/ReC82/Dig/actions/runs/52909176315). Deux runs antérieurs de la branche étaient rouges (changelog pas encore écrit, puis les six échecs ci-dessus) ; remplacés.
- **Navigateur** (Chromium, serveur de test, vrais gestes) : parcours réel complet à 390 px, essai complet à 320 px en 13 s, souris à 1280 px, EN/NL/ES à 320 px,
  panel. Mauvais symbole, carré, simple toucher, Échap et bloc changé en plein tracé : aucun débit. Après un rechargement ou une réponse perdue, le sort payé est
  repris sans second débit.
- **Reconnaissance du symbole** : Z et éclair acceptés à 98–100 % (tracés simulés, avec tremblement et inclinaison) ; autres formes 0 % ; gribouillis 1,7 %.
- **Copie de la base de production** : deux démarrages, 11 tables de joueurs identiques, prototype ouvert au seul compte n° 1.
- **Production après déploiement** : les deux domaines répondent 200 en `1.0.0+0149035`, base saine, aucune erreur au journal. Huit tables de joueurs identiques avant et après.
- **Défaut trouvé et corrigé en route** : la recette du mana affichait 0 pièce, donc le bouton restait grisé ; corrigé et couvert par un test.
- **Non vérifié** : téléphone réel, lecteur d'écran, forme de tes propres tracés.

**Refaire le contrôle** : `NODE_ENV=test node --test test/magic-263.test.js` ; résultat attendu : 12 tests réussis.

## Drapeaux, changelog, Bientôt

- `mining_magic` : absent → `private` (ton compte). `magic_trial` : absent → TEST (tous). La restriction est inscrite dans `beta-flags-audit.js`.
- Changelog : `2026-12-31-essai-magie-du-mineur` (nouveauté mineure, essai gratuit seulement).
- Bientôt : « La magie du mineur » ajoutée (`magie-du-mineur`). Elle y reste jusqu'à une ouverture réelle à tous.

## API IA

3 appels `gpt-image-2.5-sunburst`, **0,22 USD** estimés, tous gardés au premier essai : atelier, fiole de mana, fragment. Le plafond du lot commun du village
(3 USD) était atteint à 2,76 : j'ai utilisé un lot propre au ticket (`magic-263.jsonl`), comme les tickets précédents. Aucun autre appel IA.

## Recette UX

Captures relues à 320, 390 et 1280 px. Tenus : action visible sans défiler, textes courts et règles dans ⓘ (U2), illustrations propres (U13), éclair sur le bloc et
version calme si les animations sont réduites (U14), aucun mot de bêta (U15), aucun défilement horizontal (U16).
Écart : à 390 px, le titre « Atelier des arcanes » est abrégé en haut de l'écran du bâtiment quand le solde est long ; c'est l'en-tête commun du village.

## Déploiement et retour arrière

- Sauvegarde avant déploiement : `~/backups/dig/dig-20261231-063158-pre-deploy-0149035.sqlite`, vérifiée.
- **Arrêt immédiat, sans code** : panel → 🧪 Avant-premières → `mining_magic` → OFF. Mana, lot en cours et bâtiment sont conservés.
- **Retour arrière du code** : passer d'abord `mining_magic` sur OFF, puis revenir à `d3483d9`. Les quatre tables ajoutées sont ignorées.

## Stockage

Dossier de session (50 Mo) et deux bases de test du worktree supprimés en fin de ticket, ainsi que les worktrees de release et du ticket. Copies de la base de production effacées aussitôt après contrôle.

## Il reste à toi

Jouer le parcours réel et me dire : le tracé est-il agréable, le sort est-il assez fort, veux-tu l'ouvrir à d'autres ? Rien d'autre n'attend ta réponse.
