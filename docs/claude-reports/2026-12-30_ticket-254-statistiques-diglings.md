# Ticket #254 : statistiques des Diglings par espèce et niveau

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : **`c32be20`**

Déjà livré : fiche des Diglings, niveaux et XP, grottes, Épreuve des profondeurs, expéditions par destination → Cette session : chaque niveau rend un Digling vraiment plus fort, l'ordre des tours est affiché, et les récoltes raccourcissent avec le niveau.

## 1. Ticket

[#254, [P1][Diglings] Statistiques évolutives par espèce et niveau](https://github.com/ReC82/Dig/issues/254). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

- Monter de niveau ne changeait ni les PV, ni l'attaque, ni la défense. Seule l'Épreuve des profondeurs ajoutait 3 % par niveau aux PV et à l'attaque.
- La « Vitesse » décidait déjà qui agissait en premier, mais rien ne le montrait. À égalité, le joueur passait toujours devant.
- Toute récolte ordinaire durait 30 min, pour tous les Diglings.

## 3. Ce que le joueur voit

- **Fiche d'un Digling** : le profil de l'espèce, les statistiques du niveau actuel et, en vert, ce que le niveau suivant apportera. Une aide se déplie sous « À quoi ça sert ? ».
- **Vitesse d'expédition** : la durée exacte, à la seconde, face aux 30 min de base. La même durée s'affiche avant d'envoyer.
- **Combat** : les deux initiatives et « Mousselin agit en premier », à chaque tour. Même affichage dans les grottes, l'Épreuve des profondeurs et les essais.
- **« Vitesse » s'appelle maintenant « Initiative »**, pour ne pas la confondre avec la vitesse d'expédition.

Fichiers principaux : `server/diglingStats.js` (formule unique), `server/wildCaveCombat.js`, `server/survival.js`, `server/creatureExplore.js`, `server/statsTrial.js`, `public/js/diglingStats.js`, `public/admin/digling-stats-admin.js`.

## 4. SHA et procédure de test

SHA intégré à `develop` : `c32be2088f429e2382629729592b7364b9df80dc`. Branche `feature/254-digling-stats`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/digling-stats-254.e2e.js`.

## 5. Règles et valeurs

Le niveau 1 garde les statistiques de naissance. Chaque niveau suivant ajoute un pourcentage de cette valeur de naissance.

| Profil | PV | Attaque | Défense |
|---|---|---|---|
| Équilibré | +4 % | +3 % | +2 % |
| Robuste | +5 % | +2,5 % | +2,5 % |
| Offensif | +3,5 % | +4 % | +1,5 % |
| Agile | +3,5 % | +3,5 % | +1,5 % |

- **Profil** : déduit des statistiques de l'espèce, jamais de sa rareté. Le panel peut l'imposer.
- **Initiative** : +1 par niveau. Une action chacun par tour, le plus rapide d'abord. À égalité, le joueur commence aux tours impairs et l'adversaire aux tours pairs. Un combattant à zéro PV ne riposte pas. Se protéger marche toujours, même pour le plus lent.
- **Vitesse d'expédition** : 0,5 à 5 % au niveau 1 selon le type, +1,5 point par niveau, 20 % au plus. Jamais moins de 25 min pour 30.
- **Bouclier** : ne monte pas.

Exemple, Mousselin de statistiques moyennes :

| Niveau | PV | Attaque | Défense | Initiative | Récolte |
|---|---|---|---|---|---|
| 1 | 90 | 8 | 10 | 12 | 29 min 08 s |
| 5 | 103 | 9,1 | 10,6 | 16 | 27 min 31 s |
| 10 | 118 | 10,5 | 11,4 | 21 | 25 min 45 s |

### Équilibre mesuré (vrai moteur, toutes les espèces)

**Grottes** : les 10 étapes sont gagnées avant comme après, aux niveaux 1, 5 et 10.

**Épreuve des profondeurs**, vague médiane atteinte, avant → après :

| Rareté | Niveau 1 | Niveau 5 | Niveau 10 |
|---|---|---|---|
| Commun | 6 → 6 | 7 → 9 | 10 → 11 |
| Peu commun | 9 → 8 | 10 → 11 | 11 → 14 |
| Rare | 11 → 11 | 13 → 14 | 13 → 16 |
| Épique | 11 → 11 | 13 → 14 | 13 → 16 |
| Légendaire | 11 → 10 | 11 → 13 | 13 → 16 |

**À savoir** : au niveau 1, certains Diglings perdent une vague. C'est l'effet de la nouvelle règle d'égalité, qui ne favorise plus toujours le joueur.

**Récoltes en continu**, au plus, au niveau 10 : 26 sorties par jour et par Digling au lieu de 24 (+8 %).

| Diglings | Sorties par jour avant | Après, au plus |
|---|---|---|
| 1 | 24 | 26 |
| 5 | 120 | 130 |
| 20 | 480 | 521 |
| 200 | 4 800 | 5 206 |

L'énergie, le butin et l'XP d'une sortie ne changent pas. Ce calcul compte le repos : chaque sortie coûte 10 d'énergie, soit 30 min à la maison.

**Pour changer une valeur** : panel → Mon village → Niveaux & forge → 📈 Statistiques des Diglings. Le tableau compare toutes les espèces aux niveaux 1, 5 et 10. Les bornes sont vérifiées par le serveur et chaque changement est journalisé.

## 6. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 358/358 fichiers, 2834/2834 tests verts en 19 min 42 s (arbre `3865fa52b01b`). Preuve réutilisée pour `develop` et la release, même contenu. Une première validation, rouge à cause des anciennes durées fixes et d'une annonce trop longue, a été corrigée avant celle-ci.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52645049734), sur [develop](https://github.com/ReC82/Dig/actions/runs/52648003537) et sur [main](https://github.com/ReC82/Dig/actions/runs/52648379138). Un premier passage de la branche était [rouge](https://github.com/ReC82/Dig/actions/runs/52643973284) pour les mêmes raisons ; il est remplacé.
- **Version servie** : `1.0.0+c32be20` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Tests ajoutés (11)** : gains stricts à chaque niveau pour toutes les espèces, fiche identique au moteur, ordre annoncé identique à l'ordre joué, égalité, KO, garde du plus lent, combats commencés avant, durée figée au départ, réglages, 200 Diglings, essai isolé pour un compte standard et `lody`.
- **Navigateur** (serveur de test) : fiche, envoi, grotte, Épreuve des profondeurs, essai complet et panel ; 320, 390 et PC, cinq langues à 320 px pour la fiche.
- **Neuf anciens fichiers de tests** supposaient une durée fixe de 30 min, ou aucun gain de niveau. Leurs attentes suivent maintenant la règle de ce ticket ; aucun test n'a été retiré.

### Recette accélérée (#219)

Paramètres → Bêta → « 📈 Essayer les statistiques (1 min) ». Un Mousselin prêté au niveau 1, 5 ou 10, trois combats (adversaire plus lent, plus rapide, même initiative) et deux expéditions qui partent ensemble. Parcours complet joué en 35 à 37 secondes. Attendu : l'ordre annoncé est celui qu'on voit, et le niveau 10 rentre avant le niveau 1. Expéditions 100 fois plus rapides, tout le reste au vrai barème. Rien de réel n'est utilisé ni gagné. Ouvert à tous, même sans Digling.

### Recette UX

- **Tenus** : essentiel visible à 320, 390 et PC (U1–U17), rien de coupé ni de défilement horizontal, aide repliée, aucun mot de développement, noms accessibles.
- **U13 (visuels)** : pictogrammes existants, aucun nouvel objet de jeu à illustrer.
- **U14 (animations)** : l'animation de combat existante joue l'ordre réel.

### Limites

- **Italien** : la fiche et l'essai sont traduits ; en combat, le texte de l'ordre s'affiche en anglais, comme le reste de cet écran.
- **À 320 px**, le mot « Compétence » se coupe sur le bouton de combat des grottes. C'était déjà le cas ; à corriger dans un ticket d'ergonomie.
- **Vieux parcours navigateur de #245** : il cherche l'Épreuve des profondeurs à son ancien emplacement et échoue avant tout combat. J'ai vérifié cet écran dans le parcours de ce ticket ; le script reste à réparer.
- **Incident de session, sans effet** : un serveur de test mal lancé a tenté une fois le port 3000. La production l'occupait, il s'est arrêté aussitôt. Il n'a ouvert qu'une base neuve dans mon dossier de travail ; la production n'a pas redémarré et sa base n'a rien reçu.

### À observer à l'usage, sans bloquer

La progression réelle dans l'Épreuve des profondeurs, et le rythme des récoltes des joueurs qui ont beaucoup de Diglings.

## 7. Déploiement et essai du propriétaire

En production depuis le 30/12/2026 à 01:44 (Bruxelles), `ab3f929 → c32be20`. Sauvegarde vérifiée avant : `dig-20261230-014417-pre-deploy-c32be20.sqlite`. Répétition préalable sur une copie de la base : empreintes identiques, copie supprimée. Après : journal sans erreur, base saine, comptes, sauvegardes, classements, Diglings et expéditions identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur sur téléphone et PC. Les écrans connectés ont été vérifiés sur le serveur de test, pas avec un compte réel.

**Migration** : une table de réglages ajoutée, aucune donnée de joueur réécrite.

**Retour arrière** : décocher « Progression active » dans le panel. Les Diglings retrouvent aussitôt leurs statistiques de naissance et les 30 min. Rien à restaurer. Revenir au code `ab3f929` est aussi possible : la table ajoutée reste, inutilisée.

**Essai (2 min)**

1. Collection → Diglings → touche un Digling : lis ses statistiques et les gains en vert.
2. Lance une expédition : la durée annoncée est la sienne, à la seconde.
3. Entre dans une grotte : l'ordre du tour s'affiche au-dessus de « Tour 1 ».
4. Pour comparer les niveaux sans attendre : Paramètres → Bêta → « Essayer les statistiques ».

**Classement** : Après lancement.

## 8. Choix faits seul

- **Quatre profils** plutôt qu'un réglage par espèce : l'hypothèse +4 / +3 / +2 % du ticket reste le profil équilibré.
- **Égalité alternée** : visible, prévisible, sans hasard ni avantage permanent.
- **Une seule progression** : l'ancien bonus de 3 % par niveau de l'Épreuve des profondeurs ne s'ajoute plus aux nouveaux gains.
- **Combats et sorties en cours** : gardent leurs valeurs et leur ordre de départ.
- **Changelog** : `2026-12-30-statistiques-diglings` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe.
- **Drapeaux** : `stats_trial` créé, ouvert en essai gratuit pour tous. Aucun autre drapeau changé.
- **API IA** : aucun appel IA.

## 9. Décisions demandées

Aucune décision utilisateur nécessaire.

## 10. Reste à faire

- #255 (compétences) et #256 (sacoches) s'appuieront sur ces statistiques. La formule de durée accepte déjà une charge, nulle aujourd'hui.
- Réparer le parcours navigateur de #245.

**Nettoyage de fin de ticket** : dossier de session (30,7 Mo), worktree du ticket et worktree de release supprimés ; branche conservée ; aucun échec.
