# Ticket #252 : Mes Diglings en cartes

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : **`cdd8497`**

Déjà livré : liste au village, longues fiches en Collection, bestiaire → Cette session : une galerie de cartes commune, des filtres, une fiche à rubriques, et l'expédition bien distincte de l'aventure.

## 1. Ticket

[#252, [P1][UX Diglings] Mes Diglings](https://github.com/ReC82/Dig/issues/252). GO écrit du propriétaire du 29/12/2026, complété par son commentaire de 14:22 UTC (expédition ≠ aventure).

## 2. État réel avant

- **Collection** : fiches complètes les unes sous les autres. À 50 Diglings, une page de 53 000 px ; à 390 px de large, aucune fiche entière à l'écran.
- **Village** : liste compacte, sans filtre. Une aventure en cours y était affichée « En expédition ».
- **Serveur** : 3,2 à 3,8 s de réponse à 200 Diglings, 6,5 s à 500. Le serveur entier attendait pendant ce temps.

## 3. Ce que le joueur peut faire

- **Voir ses Diglings en cartes**, avec la même vue depuis Collection, la maison et la bulle du village. Chaque carte montre portrait, nom, numéro, type, rareté, résonance, niveau, stamina et activité.
- **Filtrer d'un appui** par activité : disponible, butin prêt, lieu découvert, expédition, aventure, camp, combat, repos. Le bouton 🔍 ouvre la recherche (nom ou numéro), le tri et les filtres de type, rareté, régime, résonance, provenance et favoris.
- **Récupérer depuis la carte**, ou « Tout récupérer » dès deux butins d'expédition. Les aventures restent à part, car chaque découverte se lit.
- **Ouvrir une fiche** : grande carte avec activité, niveau, stamina, cinq statistiques, capacité de combat et « Peut récolter ». En dessous, cinq rubriques : Activité, Aperçu, Compétences, Entraînement, Équipement.
- **Revenir à la même place** : filtre, tri, défilement et carte sont retrouvés.
- **Distinguer les deux sorties** : 🧺 « En expédition », avec le lieu, et 🧭 « En aventure », avec « Nouveau lieu ». Au retour : 🎒 « Butin prêt » ou 🗺️ « Lieu découvert ». Mêmes mots dans les cartes, la fiche et la fenêtre Aventures. Le type vient du serveur, jamais de la durée, et le lieu d'une aventure n'est pas dévoilé.

Aucun gain, coût, durée ni règle de jeu ne change.

Fichiers principaux : `public/js/diglingCards.js`, `public/js/creatures.js`, `public/css/diglings.css`, `server/viewCache.js`, `server/creatureExplore.js` (`claimAll`).

## 4. SHA et procédure de test

SHA intégré à `develop` : `cdd8497e1900b3dd411134bbed426a227e049765`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/mes-diglings-252.e2e.js`.

## 5. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 356 fichiers sur 356, 2814 verts sur 2814 en 18 min 36 s (arbre `1e9518cfb96c`). Preuve réutilisée pour `develop` et la version livrée, au contenu identique. Une première exécution avait un échec : un test de l'incubateur comparait une adresse exacte, que la vue allégée complète désormais. Test corrigé, puis suite complète relancée.
- **GitHub Actions** : Verdict success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52627986677), [`develop`](https://github.com/ReC82/Dig/actions/runs/52627994141) et [`main`](https://github.com/ReC82/Dig/actions/runs/52628906694). Aucun échec.
- **Version servie** : `1.0.0+cdd8497` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Tests ajoutés (7)** : filtres et tri de 0 à 500, expédition et aventure de même durée, échéance à la milliseconde, vue compacte identique, « Tout récupérer » sans double crédit, séances du camp, cinq langues.
- **Navigateur** (serveur de test, comptes isolés de 0, 1, 2, 3, 50, 200 et 500 Diglings) : 60 contrôles verts. Deux sorties simultanées, F5, second appareil, retours, filtres, coupure de réseau, village et retour du téléphone. Captures à 320 (cinq langues), 390 et PC.
- **Anciens parcours relancés après adaptation** : grottes 80/80, sceaux 75/75, aventures 58/58, Niviko 33/33, historique d'XP 26/26.

| Mesure | Avant | Après |
|---|---|---|
| Calcul serveur, 200 Diglings | 2 652 ms | 238 ms |
| Calcul serveur, 500 Diglings | 5 632 ms | 458 ms |
| Collection à 390 px, Diglings entiers à l'écran (50 possédés) | 0 | 2, avec « Tout récupérer » affiché |
| Village à 390 px, Diglings entiers à l'écran | 7 lignes | 6 cartes, avec type, rareté et numéro en plus |
| Récupérer 4 butins depuis la liste | 4 fiches à ouvrir ou à atteindre | 1 appui |

### Limites

- **Collection à 390 px** : l'en-tête du jeu et les onglets prennent environ 160 px. Deux cartes entières et deux entamées tiennent à l'écran.
- **Favoris et tri** : gardés sur l'appareil, pas sur le compte.
- **Anciens parcours manuels** du camp, de la sacoche et des résonances : ils attendent toutes les fiches ouvertes à la fois et restent à adapter. Leurs tests automatiques passent.
- **Petite notification de retour** : inchangée. La grande fenêtre illustrée est le ticket #259.

### Recette accélérée (#219)

Aucun nouveau cycle long : pas d'essai à ajouter. L'état « de retour » a été vérifié sur des sorties préparées.

### À observer à l'usage, sans bloquer

Un vrai téléphone, et la lecture des cartes avec ta vraie collection.

## 6. Déploiement et essai du propriétaire

Mis en ligne le 29/12/2026 à 23:36 (heure de Bruxelles), sauvegarde vérifiée juste avant. Essai préalable sur une copie de la base, supprimée ensuite. Après mise en ligne : réponses 200 sur les deux domaines, base saine, journal sans erreur, comptes, sauvegardes et classements identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur dans un navigateur ; l'écran connecté a été vérifié sur le serveur de test, pas avec un compte réel.

**Retour arrière** : redéployer `e15e126`. Aucune migration, aucun drapeau, aucune donnée à reprendre.

**Essai (2 min)**

1. Collection → Diglings : tes Diglings sont en cartes.
2. Envoie un Digling en expédition et un autre à l'aventure. Les cartes disent 🧺 et 🧭, avec le temps restant.
3. Touche 🧭 en haut : seul celui en aventure reste. Touche encore pour tout revoir.
4. Ouvre une carte, passe sur les cinq rubriques, puis Retour : tu retrouves la même place.
5. Village → bulle Mes Diglings : même écran.

**Classement** : Après lancement.

## 7. Choix faits, réglables

- **Recherche et filtres derrière 🔍**, pour montrer les cartes d'abord.
- **24 cartes par lot**, la suite arrive en défilant.
- **60 expéditions au plus** par « Tout récupérer » ; au-delà, l'écran dit combien il en reste.
- **Diglings d'essai** : repliés à part, hors du compte.

Pour la suite : #254, #255 et #256 ajoutent leur contenu dans les rubriques existantes. Rien n'est annoncé dans l'écran avant d'être livré.

## 8. Recette UX, API IA, annonces

- **Recette UX** : U1 à U16 tenus sur les captures à 320, 390 et PC. U17 sans objet. Aucun défilement horizontal, cibles d'au moins 44 px dans la galerie, libellés en plus des couleurs. Aucun mot « bêta » ni nouveau bouton d'essai. Pictogrammes d'activité en emoji (U13 : à illustrer avec le lot graphique #167).
- **API IA** : aucun appel IA.
- **Changelog joueur** : `2026-12-29-mes-diglings-cartes` (nouveauté).
- **Onglet Bientôt** : aucune annonce n'existait ; la fonction est livrée directement.
- **Drapeaux** : aucun changement.

## 9. Nettoyage

Nettoyage #138 : 3 éléments supprimés (859,6 Mo : dossier de session, copie de livraison, copie de travail du ticket), 0 conservé, 0 échec. Dix captures avant/après gardées sur la machine, dans `~/.local/state/dig-orch/reports/ticket-252-captures`. Elles ne sont pas publiées, car le dépôt est public.
