# Ticket #198 — [P2][DA Grottes] Interface de combat illustrée (reprise), après l'arène animée

https://github.com/ReC82/Dig/issues/198 · Session DIGORCH du 27/12/2026

## État réel — reprise du 27/12/2026 (interface de combat)
**EN LIGNE — TEST GRATUIT (tous)**, SHA servi `eb893a2`. En attente de ta recette. Classement : **Après lancement** (visuel).

Déjà livré : arène au sol et gestes animés, validés par toi → Cette session : l'interface autour du combat.

![Avant / après](img/2026-12-27_ticket-198-hud-avant-apres.jpg)

- **Actions** : trois cartes illustrées (griffes d'ambre, bouclier de saphir, orbe d'opale) avec « 15 dégâts » ou « 11 → 3 dégâts ». En recharge : carte grise en pointillés, « Dans 2 tours ». La carte jouée s'enfonce, les deux autres s'assombrissent pendant le tour.
- **Annonce** : attachée à la fiche de l'adversaire et à son nom (« Karsto prend son élan »). Couleur et picto par intention : attaque orange, élan jaune, coup puissant rouge, boule turquoise.
- **Fiches** : vie écrite dans la barre, bouclier en pastille bleue, étape à part, tour en petit badge.
- **Sortie unique** : « Quitter » remplace la croix et le lien. Il propose Rester, Faire une pause (combat gardé) ou Abandonner (étape à refaire). Retour Android met toujours en pause directement.
- **Bas d'écran** : le vide devient le sol de la grotte, et les cartes sont plus hautes.

Captures : [320 px](img/2026-12-27_ticket-198-hud-320.jpg) · [PC](img/2026-12-27_ticket-198-hud-pc.jpg) · [Quitter](img/2026-12-27_ticket-198-hud-quitter.jpg)

**Inchangé** : arène, animations, dégâts, vie, boucliers, recharge, énergie, attente d'1 h, progression, isolation. Aucun fichier du serveur de jeu modifié, aucune migration, aucun drapeau.

### Test à faire en jeu (2 min)
1. Recharger, puis Collection → Inventaire → Diglings → Grottes sauvages → Combattre.
2. Lire l'annonce du Karsto, jouer les trois cartes, vérifier la recharge de la compétence.
3. Quitter → Faire une pause, puis revenir : le combat reprend au même tour.

### Vérifications
- **Tests locaux** : `validate.js`, profil STANDARD, 12/301 fichiers, 109/109 verts en 27 s (arbre `82e1d81476ba`) ; preuve réutilisée pour `develop` et la release.
- **GitHub Actions** (suite complète) : success sur `develop` `eb893a2` (https://github.com/ReC82/Dig/actions/runs/52107942467) et sur la branche `004707a` (https://github.com/ReC82/Dig/actions/runs/52107934838).
- **Chromium #198** : 675/675. Les 4 annonces en 4 langues à 320, 390 et PC : aucun mot coupé, aucune créature recouverte, boutons d'au moins 44 px visibles sans défiler ; pause, abandon, double appui, fermeture et rechargement en plein geste, animations coupées.
- **Chromium #184** : 54/54, 33/33 et 15/15. Un premier essai de la partie « nid » a échoué à cause d'une clé d'administration de test trop courte (mon réglage), corrigée ensuite.
- **Non vérifié** : vrai téléphone ; réglage « grande taille de texte » du téléphone.

### Déploiement
`develop`, `main` et production : `eb893a2`, servi depuis le 27/12 à 13:27. Branche `feature/198-arene-combat`. Sauvegarde vérifiée : `~/backups/dig/dig-20261227-132745-pre-deploy-eb893a2.sqlite`.
Copie de base puis production : données joueurs identiques ; les deux domaines répondent 200 ; journal sans erreur ; `quick_check` ok. Retour arrière : code `a26588f`, sans toucher à la base.

### Choix faits seul
- « Dégâts » plutôt que « PV » : une partie du coup peut être absorbée par le bouclier.
- L'énergie n'est pas affichée en combat : elle est dépensée à l'entrée et ne change plus.
- Une illustration commune à toutes les compétences spéciales ; le nom reste celui de l'espèce.
- Pas d'indicateur « ta phase / riposte » : l'animation le montre déjà.

### Recette UX, API IA, changelog
- **UX** : actions visibles sans défiler, aucun long texte. U13 : trois illustrations originales, aucun placeholder. U14 : aucune animation ajoutée qui retarde un tour. À 320 px, le titre de la grotte passe sur deux lignes.
- **API IA** : 3 appels `gpt-image-2.5-flare`, premiers essais retenus, **0,21 USD** estimé.
- **Changelog** : `2026-12-27-combat-grottes-interface` (nouveauté, inscrits). Pas d'annonce Bientôt : déjà jouable.

### Décisions demandées et reste à faire
Aucune décision utilisateur nécessaire. Rien d'autre à réaliser, hors tes retours.

### Nettoyage
Dossier de session, bases de test, worktree de release et worktree du ticket supprimés ; branche conservée.

---

# Première livraison (`a26588f`) — arène animée

## État réel
**EN LIGNE — TEST GRATUIT (tous)**, SHA livré `a26588f`. Rendu validé par toi le 27/12. Classement : **Après lancement** (visuel).

Déjà livré : combats des grottes jouables en essai gratuit (#184) → Cette session : créatures posées au sol et vraie animation pour chaque action.

## Résultat
![Aperçu animé](img/2026-12-27_ticket-198-apercu.webp)

Aperçu dans l'ordre : attaque et riposte, Boule d'opale, protection contre un coup puissant, roulade du Mousselin, Karsto en boule.

![Avant / après](img/2026-12-27_ticket-198-avant-apres.jpg)

- **Au sol** : les pattes reposent sur les deux dalles claires du décor, avec une ombre qui suit la créature. Les adversaires se regardent.
- **Attaque** : élan, course au sol, impact, recul de la cible, retour à sa place. Le Karsto fait de même quand il riposte.
- **Se protéger** : la créature se tasse sous une bulle bleue ; le coup reçu fait un éclat bleu et presque pas de recul.
- **Boule d'opale** : une boule nacrée part d'Opalisse, traverse l'arène et touche le Karsto.
- **Karsto en boule** : nouvelle illustration, visible avant ton coup, puisque ses dégâts sont déjà réduits.
- **Opalisse** respire et cligne des yeux (#185) ; les autres créatures restent fixes au repos.
- **Dégâts et bouclier** s'affichent séparément. Avant, un coup absorbé affichait « −0 » et le bouclier restant disparaissait.

## Cause du défaut
Le décor était recadré selon la hauteur de l'écran : sur mobile, les deux dalles sortaient en partie du cadre. Les créatures étaient
placées par rapport aux panneaux de vie, sans lien avec le sol. Le décor garde maintenant ses proportions (même image source, recadrée
en 3:2) et les créatures sont placées par rapport à lui.

## Inchangé
Moteur, dégâts, difficulté, 5 étapes, attente d'1 h, énergie, progression acquise, œuf d'essai, isolation. Aucune migration, aucun drapeau modifié.

## Fichiers
- Nouveau `public/js/combatArena.js` : scène et gestes, réutilisables pour un futur combat.
- `public/js/wildCave.js`, `public/css/wild-cave.css`, `public/index.html` : écran de combat.
- `server/wildCave.js`, `server/wildCaveData.js` : orientation, pose et identifiant de compétence ajoutés à la vue (affichage seulement).
- `public/assets/creatures/caves/v2/arene-sol.webp` (remplace `arene.webp`) et `karsto-boule.webp`.
- `docs/CREATURE-ANIMATION.md`, section « Combat ».

## Vérifications
- **Tests locaux** : `validate.js`, profil CRITIQUE, 301/301 fichiers, 2295/2295 verts en 14 min 52 s (arbre `cbd8501df25d`) ; preuve réutilisée pour `develop` et la release.
- **GitHub Actions** : success sur `develop` `a26588f` (https://github.com/ReC82/Dig/actions/runs/52099068264) et sur la branche `33b6145` (https://github.com/ReC82/Dig/actions/runs/52097247480).
- **Parcours #198 dans Chromium** : 185/185. Cinq espèces à 320 px, deux aussi à 390 px et PC : pattes dans l'ombre, créature entière, aucun
  panneau recouvert. Chiffres affichés identiques au tour du serveur, double appui, fermeture et rechargement en plein geste, animations coupées.
- **Parcours #184** : 54/54, 33/33 et 15/15. Deux attentes du test ont été adaptées : l'avis « autre appareil » (#150) pouvait couvrir
  l'écran, et l'issue du combat reste maintenant lisible environ une seconde en mouvement réduit.
- **Non vérifié** : fluidité sur un vrai téléphone (Chromium sur serveur seulement).

## Déploiement
- SHA sur `develop`, `main` et en production : `a26588f`, servi depuis le 27/12 à 12:07. Branche `feature/198-arene-combat`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-120737-pre-deploy-a26588f.sqlite`.
- Copie de la base puis production : comptes, sauvegardes, classements, saisons, Diglings, œufs et combats de grotte identiques.
- Les deux domaines répondent 200 avec la bonne version ; journal du service sans erreur ; `quick_check` ok.
- Retour arrière : code `4685ec4`, sans toucher à la base.

## Test à faire en jeu
1. Collection → 🎒 Inventaire → 🦎 Diglings → **Grottes sauvages** → Combattre avec Opalisse.
2. Avant de jouer : les deux créatures touchent leur dalle et se regardent.
3. **Attaquer**, puis **Se protéger** quand le Karsto annonce un coup puissant, puis **Boule d'opale** quand elle est disponible.
4. Quand il annonce « se met en boule », attaquer : il doit être en boule avant le coup.
5. Fermer la grotte en pleine animation puis revenir : le tour a compté une seule fois.

## Recette UX
Captures relues : [320](img/2026-12-27_ticket-198-320.jpg), 390 (ci-dessus), [PC](img/2026-12-27_ticket-198-pc.jpg). Boutons visibles sans défiler, aucun texte ajouté.
U13 : nouvelle pose tirée de l'illustration validée. U14 : gestes de 0,2 à 0,8 s, sans flash ; mouvement réduit et réglage « Animer mes Diglings » respectés
(mêmes poses et chiffres, sans déplacement).
Remarqué, non modifié : à 320 px, le bouton « Compétence » des espèces sans nom de compétence se coupe (« Compéten-ce »).

## API IA
1 appel `gpt-image-2.5-sunburst` (Karsto en boule, premier essai retenu) : **0,081 USD** estimé.

## Changelog et Bientôt
Entrée `2026-12-27-combat-grottes-anime` (nouveauté, inscrits). Aucune annonce Bientôt : la fonctionnalité est déjà jouable.

## Choix faits seul
- Les pattes sont repérées automatiquement dans l'image : une illustration changée dans l'atelier reste au sol sans réglage.
- Les compétences qui sont des roulades, charges ou morsures se jouent au contact ; les autres partent en projectile de la couleur de l'espèce.
- Pas de nouvelle pose pour les autres espèces, qui attendent ton avis sur #185.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à faire
Rien dans ce ticket, hors tes retours.

## Nettoyage
Dossier de session (65 Mo : captures, bases et serveurs de test) et worktree du ticket supprimés en fin de session ; worktree de release retiré ; branche conservée.
