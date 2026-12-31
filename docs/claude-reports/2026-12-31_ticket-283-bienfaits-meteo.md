# #283 — Bienfaits du climat : récoltes, découvertes, plantes et puits

Ticket : [#283 — [P2][Village/Climats] Ajouter les bienfaits météo — cultures, récoltes, découvertes et puits](https://github.com/ReC82/Dig/issues/283)

**EN LIGNE — BÊTA RÉELLE (tous)**. Version servie : `1.0.0+fee25ce`, 19:27 le 31/12/2026. En attente de ta recette.

Déjà livré : neuf climats qui peuvent rendre malade un type de Digling (#279) → Cette session : chaque climat raccourcit aussi certaines activités.

![Climat du jour, choix du Digling, puits](ticket-283/bienfaits.jpg)

## 1. À essayer dans le vrai jeu (3 min)

1. **Village** : touche le rond du climat, en haut à gauche de la carte. Tu vois les avantages en vert, les gênes en orange et le climat de demain.
2. **Exploration → un lieu → Choisir un Digling** : ceux qui profitent du climat portent « −15 % de temps aujourd'hui ». En bas : « 25 min au lieu de 29 min 25 s ». Envoie-le (⚡10, environ 25 min) : la durée ne change plus.
3. **Village → une parcelle libre → Planter** : chaque graine montre sa famille et, si le climat l'aide, sa durée du jour.
4. **Village → Puits** : la durée change seulement sous Gel, Marée ou Frémissement.

Les jours à venir : **31/12 Cendres** (récoltes Air, découvertes Feu, toutes les plantes), **01/01 Brumes** (récoltes Nature, découvertes Eau, plantes de brume), **02/01 Gel** (Glace, plantes de givre, puits plus long), **04/01 Marée** (récoltes Eau, puits plus court).

Cette livraison ne vaut pas validation de #279 (maladies et Pharmacie), que tu n'as pas encore jugé.

## 2. Valeurs retenues

Durée de l'activité ce jour-là ; « −15 » = 15 % plus court.

| Climat | Type fragile (inchangé) | Récolte | Découverte | Plantes | Puits |
|---|---|---|---|---|---|
| Fournaise du noyau | Glace | Feu −15 | Air −15 | soleil −15 | – |
| Gel des cavernes | Feu | Glace −15 | Glace −15 | givre −15 | **+20** |
| Cendres du crépuscule | Nature | Air −15 | Feu −15 | toutes −10 | – |
| Sécheresse des filons | Eau | Terre −15 | Roche −15 | soleil −10 | – |
| Marée des profondeurs | Terre | Eau −15 | – | – | −20 |
| Brumes corrosives | Roche | Nature −15 | Eau −15 | brume −15 | – |
| Calme des abysses | Air | Foudre −15 | tous −10 | – | – |
| Brouillard conducteur | Foudre | Cristal −15 | Nature −15 | brume −10 | – |
| Frémissement tectonique | Cristal | Roche −15 | Terre −15 | – | −10 |

- ☀️ **Plantes de soleil** : blé, pommier, lampiole, racine dorée, radis d'ambre, cendrelle, éclatier.
- 💧 **Plantes de brume** : roncier, champignon, roseau, perle des marais, nébélis.
- ❄️ **Plantes de givre** : saxifrage, airelle, givretille, sauge de lune, prismefleur.

Chaque type de Digling a donc son jour de récolte dans le cycle de neuf jours. La seule gêne est le puits sous Gel : 36 min au lieu de 30, jamais bloqué.

**Ce qui ne bouge jamais** : butin, chances, graines garanties, XP, énergie, coûts, maladies, combats, minage, classement, incubation, événements.

## 3. Règles

- **Au lancement** : la durée est calculée par le serveur puis gelée. Changer de jour, de réglage ou d'appareil n'y touche plus. Ce qui était déjà en cours n'est pas modifié.
- **Minuit (Bruxelles)** : si l'écran est resté ouvert et que le climat a changé, le lancement est refusé avec un message, rien n'est débité et la nouvelle durée s'affiche.
- **Arbres et buissons** : chaque nouveau cycle de fruits prend le climat du jour où il commence.
- **Engrais** : il retire toujours 20 % du temps restant.
- **Cumul** : vitesse, sacoche et chariot sont comptés d'abord, le climat une seule fois ensuite. Une sortie ne descend jamais sous 70 % de sa durée de base (21 min pour 30).

## 4. Effet sur l'économie (simulation, 90 jours)

| Joueur | Récoltes | Découvertes (un Digling Feu) | Puits | Blé |
|---|---|---|---|---|
| Nouveau, 3 visites par jour | 0 % | 0 % | 0 % | 0 % |
| Actif, toutes les 30 min | 0 % | 0 % | −5,4 % | +2,8 % |
| Très actif, toutes les 5 min, 1 à 45 Diglings | +1,3 à +1,9 % | +1,4 % | −0,8 % | +2,8 % |

Aucune inflation. Pour qui passe peu souvent, le bienfait est surtout du confort : l'activité est prête plus tôt, mais il ne récolte pas davantage. Un joueur actif aux passages espacés de 30 min perd un peu d'eau, à cause des jours de Gel.

Exemples pour une récolte de 30 min un jour favorable : 25 min 30 s ; Digling au plus rapide, environ 21 min ; avec grande sacoche en plus, environ 24 min.

## 5. Régler ou arrêter

Panel → **Climats et Pharmacie** → « Bienfaits et gênes du jour » : une ligne par climat, activité et type, de −20 à +20 %, avec aperçu immédiat de la durée. Un changement vaut pour les prochains lancements.

- **Arrêter** : décoche « Bienfaits actifs » et « Gênes actives ». Les maladies ont leur propre case.
- **Retour au code précédent** (`dc7281d`) : décoche d'abord ces deux cases. Seule trace : un arbre au cycle raccourci reprend sa durée normale. Aucune donnée à réparer.

## 6. Contrôles

- **Tests locaux** : profil CRITIQUE, 401 fichiers sur 401, 3222/3222 verts en 22 min 34 s (arbre `9fcef3f196d7`) ; preuve réutilisée pour `develop` et la mise en ligne. 12 tests nouveaux.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/53012314152), [`develop`](https://github.com/ReC82/Dig/actions/runs/53016680189) et [`main`](https://github.com/ReC82/Dig/actions/runs/53016992257).
- **Navigateur réel** (320, 390, 768 et 1280 px) : 89 contrôles sur 89, panel compris. Il a révélé un défaut, corrigé avant la livraison : au puits, l'ancienne durée restait affichée après un changement de climat.
- **Version servie** : `1.0.0+fee25ce` sur les deux adresses à 19:27. Page réelle chargée à 390 et 1280 px sans erreur, sans connexion à ton compte.
- **Données** : comptes, parties, classements, village, Diglings et stocks identiques avant et après, aussi lors de l'essai sur une copie de la base. Sauvegarde vérifiée : `dig-20261231-192744-pre-deploy-fee25ce.sqlite`.

## 7. Choix faits seul

- Un seul levier, la durée : c'est lisible et sans effet sur les gains rares.
- −15 % pour un type ou une famille, −10 % quand tout le monde en profite, −20 % pour le puits seul.
- Le climat s'ouvre depuis la carte du village et non depuis l'écran Dig, pour ne pas le charger.
- Pas d'essai rapide : les activités courtes suffisent pour juger dans le vrai jeu.

## 8. Limites

- Pas essayé sur un vrai téléphone.
- Trois des neuf climats ont été joués dans le navigateur (Gel, Calme, Marée) ; tous sont couverts par les tests automatiques. Le verger et l'historique des sorties sont testés automatiquement, sans capture.
- Le parcours navigateur de #279 a calé une fois à l'ouverture de la Pharmacie, puis est passé en entier sans changement de code : il attend une durée fixe, trop courte quand la machine est chargée. Je n'ai rien corrigé là-dessus.

## 9. Rapport obligatoire

- **Changelog joueur** : `2026-12-31-bienfaits-climat.json` (nouveauté, majeure, inscrits, ouvre les Diglings). **Bientôt** : aucune annonce, la fonction est active dès la livraison.
- **Drapeaux** : aucun changé ; tout suit `climates`, déjà public.
- **Données** : une colonne ajoutée, `village_orchards.cycle_fruit_ms`, vide pour l'existant.
- **API IA** : aucun appel IA ; les neuf illustrations de climat existaient.
- **Recette UX** : U1, U2, U4 à U9, U13 à U16 tenus à 320, 390, 768 et 1280 px, sans débordement, en cinq langues à 320 px.
- **Nettoyage #138** : dossier de session (81,1 Mo) et deux bases de test (11 Mo) supprimés, worktree de mise en ligne retiré, worktree du ticket retiré après intégration, 0 échec.
- **Décisions** : aucune décision utilisateur nécessaire. Classement : après lancement.
- **Fichiers** : `server/climateEffects.js` (nouveau), `climate.js`, `creatureExplore.js`, `adventures.js`, `crops.js`, `orchard.js`, `well.js` ; écrans `climate.js`, `adventures.js`, `creatures.js`, `village.js` ; panel `climate-admin.js` ; tests `climate-effects-283.test.js`, `e2e/climate-283.e2e.js` ; mesure `tools/balance/climate-283-sim.js`.
