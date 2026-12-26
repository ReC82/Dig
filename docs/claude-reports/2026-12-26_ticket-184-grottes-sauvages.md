# Ticket #184 — Grottes sauvages PvE des Diglings

- Ticket : #184 « [P2][Diglings] Grottes sauvages PvE — prototype de conquête sur plusieurs jours et œuf exclusif » — https://github.com/ReC82/Dig/issues/184
- Session DIGORCH du 26/12/2026.

## 1. État réel

**Déployé en production `110a920` le 26/12/2026 à 10:08** (Bruxelles), **en recette privée pour le compte `lody` seul**. Les autres joueurs ne voient que
l'annonce « Bientôt ». Le prototype est jouable du début à la fin.

**Les cinq visuels sont provisoires** : dessins vectoriels faits maison, car les crédits image OpenAI sont épuisés (section « API IA »).

![Aperçus : carte, combat, nid, œuf](ticket-184/apercus.webp)

## 2. Résultat

- Une grotte, la **Grotte des Karstos**, et une espèce exclusive proposée : le **Karsto**, un hérisson de calcaire (type roche, épique).
- **Cinq étapes** : entrée, galerie basse, salle des piliers, pont des veilleurs, gardienne du nid. Une étape gagnée reste acquise, même après des semaines d'absence.
- **Combat au tour par tour, sans hasard.** L'adversaire annonce son geste ; on choisit Attaquer, Se protéger ou la compétence. Les dégâts sont affichés avant de choisir.
- **Une victoire par jour au plus**, minuit heure de Bruxelles : la grotte prend donc au moins cinq jours.
- Un combat coûte 15 de stamina. Une défaite ne retire rien d'autre et la créature ne risque rien.
- Au bout, **un œuf garanti**, à recueillir soi-même, une seule fois. Il ouvre la fenêtre de découverte habituelle, puis va dans l'incubateur.
- Fermer le jeu en plein combat le suspend : on le reprend au même tour, sur n'importe quel appareil.
- Une créature ne peut pas être à la fois en expédition et au combat.

### Barème proposé (à valider)

| Étape | PV | Attaque | Défense | Bouclier | Vitesse | Gestes, en boucle |
|---|---|---|---|---|---|---|
| 1. Entrée | 52 | 8 | 8 | 0 | 8 | attaque, élan, coup puissant |
| 2. Galerie basse | 62 | 9 | 9 | 4 | 8 | attaque, attaque, élan, coup puissant |
| 3. Salle des piliers | 66 | 10 | 10 | 6 | 9 | attaque, carapace, élan, coup puissant |
| 4. Pont des veilleurs | 70 | 11 | 11 | 8 | 10 | élan, coup puissant, attaque, carapace |
| 5. Gardienne du nid | 80 | 11 | 12 | 10 | 10 | attaque, élan, coup puissant, carapace, attaque |

Vie restante de la créature après un combat joué en lisant les annonces, puis en attaquant sans arrêt (statistiques moyennes de l'espèce) :

| Espèce | Étape 1 | Étape 3 | Étape 5 |
|---|---|---|---|
| Mousselin (commun) | 69 % / 58 % | 60 % / 27 % | 18 % / **défaite** |
| Opalisse (rare) | 83 % / 74 % | 75 % / 50 % | 30 % / **défaite** |
| Fougerol | 87 % / 74 % | 82 % / 65 % | 52 % / 26 % |
| Cendrako | 96 % / 96 % | 93 % / 93 % | 82 % / 55 % |

- Chaque espèce peut gagner chaque étape, même avec des statistiques 10 % sous la moyenne. Dans ce dernier cas, Mousselin et Opalisse doivent jouer finement contre la gardienne.
- Les espèces les plus fortes passent toute la grotte en attaquant sans arrêt : la difficulté n'est pas encore égale pour tous.
- Chiffres simulés : `node tools/balance/wild-cave-184-sim.js`.

### Garde-fous

- Tout est décidé par le serveur : ordre des étapes, jour, dégâts, dépense, œuf. Changer de créature, d'appareil ou d'heure sur le téléphone ne donne pas de seconde victoire.
- Double clic, renvoi ou deux appareils : un seul combat, une seule dépense, un seul tour, un seul œuf.
- Les forces sont figées au début du combat : un réglage ne change que les suivants. Le panel refuse un réglage permettant de finir en un jour.
- Le Karsto ne peut venir que du nid : le panel refuse de lui ouvrir une autre source.
- Aucune pièce, aucun fragment, aucun point de classement, aucun bonus de pioche.
- **En recette** : seules les créatures de test entrent, l'œuf est un œuf de test (hors quota, sans numéro public, absent du bestiaire) et l'incubateur reçoit une première réserve de charbon offerte (48 h).
- Extensible : une grotte, ses étapes, ses statistiques et ses prérequis sont des données. Des embranchements sont possibles sans refonte ; les types existent, mais sans effet.

Fichiers principaux : `server/wildCave.js`, `server/wildCaveCombat.js`, `server/wildCaveData.js`, `server/wildCaveRoutes.js`, `public/js/wildCave.js`, `public/admin/wild-cave-admin.js`.

## 3. Procédure de test (propriétaire, environ 10 min)

1. Jeu (Ctrl+F5) → 📦 Collection → 🎒 Inventaire → 🦎 Diglings → **Grottes sauvages**. Attendu : carte de la grotte, 0 %, une étape ouverte.
2. Choisir l'Opalisse de test, « Combattre ». Attendu : 15 de stamina en moins.
3. Attaquer sur « prend son élan », se protéger sur « coup puissant ! ». Attendu : victoire, 20 %, puis « La colonie se repose ».
4. En plein combat, fermer l'onglet et revenir. Attendu : même tour.
5. Panel → 🥚 Diglings → 🕳️ Grottes → **Jour suivant**, puis étape suivante. Répéter jusqu'à la gardienne.
6. « Recueillir l'œuf ». Attendu : fenêtre de découverte, œuf cavernicole dans 🥚 Objets spéciaux.
7. Placer l'œuf dans un incubateur libre. L'incubation proposée dure 96 h. Les 48 premières heures de charbon sont offertes ; ensuite, il faut
   recharger avec ton charbon et caresser l'œuf chaque jour.
8. Autre compte : aucune entrée « Grottes sauvages ».

La stamina remonte avec le temps. Pour enchaîner les cinq étapes, mets « Stamina par combat » à 0 dans la même carte du panel.
Tout recommencer : panel → 🧪 Avant-premières → `wild_caves` → Réinitialiser (l'œuf et le Karsto de test sont retirés, l'Opalisse reste).

Pour les développeurs : `node --test test/wild-caves-184.test.js` et `test/e2e/wild-cave-184.e2e.js` (serveur de test, port 3184).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 277/277 fichiers, **2119/2119 verts** en 14 min 22 s (arbre `73a25b219f5a`). Preuve réutilisée pour develop et la
  release, au contenu identique.
- **GitHub Actions** : branche `a63d3ba` success (https://github.com/ReC82/Dig/actions/runs/51924290004) ; develop `110a920` success
  (https://github.com/ReC82/Dig/actions/runs/51925850134) ; main `110a920` success (https://github.com/ReC82/Dig/actions/runs/51926136861).
- **Version servie** : `1.0.0+110a920` sur les deux domaines.
- **Copie de la base de production** : démarrage sain, `quick_check` ok, données des joueurs identiques avant et après.
- `test/wild-caves-184.test.js` (11 tests) : combat, accès, une victoire par jour avec minuit à la milliseconde, combat à cheval sur minuit, quarante jours d'absence, défaite, abandon, expédition, œuf unique, incubation, éclosion, réglages, remise à zéro, langues et images.
- Parcours Chromium **71/71** : 320 / 390 / PC, FR/EN/NL/ES, double clic, F5 en plein combat, second appareil, Retour du téléphone, mouvement réduit, cinq étapes, œuf, panel.
- **Défauts trouvés et corrigés pendant la recette** : boutons principaux gris, en-tête décalé, léger débordement à 320 px.
- **Non fait** : essai sur téléphone réel ; attente réelle de plusieurs jours et des 96 h d'incubation (l'heure est avancée dans les tests).

**Données des joueurs** : trois tables ajoutées (`wild_cave_settings`, `wild_cave_progress`, `wild_cave_battles`), une espèce et une édition en brouillon ; aucune donnée de joueur modifiée.

## 5. Déploiement

- `aef3f5d` → `110a920`, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-100849-pre-deploy-110a920.sqlite`.
- Après déploiement : 200 sur les deux domaines, aucun redémarrage automatique, aucune erreur trouvée au journal, `quick_check` ok. Comptes, sauvegardes,
  classements, bâtiments, inventaires, œufs et créatures identiques à la sauvegarde juste après la mise en service.
- Décision `issue184-wild-caves-owner-recette-2026-12-26` appliquée une fois.
- **Retour arrière** : panel → 🧪 Avant-premières → `wild_caves` sur OFF (parcours et œuf conservés, créature libérée). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep aef3f5d` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `wild_caves` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js`. Aucun autre changement.

## 6. Recette UX (#139)

- Tenus : action principale visible sans défiler à 320 × 640 (carte, combat, nid), règles derrière ⓘ, textes courts, cibles d'au moins 44 px, clavier et Échap, mouvement réduit, animations courtes dans l'élément concerné (élan, impact, jauge).
- **U13 non tenu** : cinq visuels provisoires (Karsto, œuf, carte, arène, nid). Ils sont propres, mais plus simples que le reste du jeu.
- Sur PC, la fenêtre reste une colonne centrée de 640 px.

## 7. API IA (#154)

**Aucun appel.** Les crédits image étaient déjà épuisés (`insufficient_quota`, 26/12 à 08:53, session #183). Les visuels définitifs sont dans la file graphique
(`docs/DA-RATTRAPAGE-167.md`) et remplaceront les provisoires sous les mêmes noms de fichiers.

## 8. Changelog, Bientôt et nettoyage

- Changelog joueur : aucun, recette privée.
- Bientôt : « Des grottes sauvages à conquérir » (`grottes-sauvages`), sans date ni nom d'espèce. À l'ouverture : `"replacesSoon": "grottes-sauvages"`.
- Animation du ticket #185 non reprise : elle n'est pas validée.
- Stockage : supprimés, dossier de session (13,3 Mo), base de test (6,2 Mo), worktree de release (242,3 Mo) et worktree du ticket ; échecs : 0.

## 9. Questions au propriétaire

1. **Gardes-tu le Karsto** (nom, hérisson de calcaire) ? Recommandé : oui.
2. **Valides-tu 5 étapes, 1 victoire par jour et 15 de stamina ?** Recommandé : oui pour ouvrir, puis ajuster sur retours.
3. **Combien d'œufs, et la grotte se rejoue-t-elle ?** Recommandé : un œuf par compte à vie, sans limite globale, grotte non rejouable. Personne n'arrive trop tard, et l'œuf reste une preuve de conquête.
4. **Ouvrir avant ou après les visuels définitifs ?** Recommandé : après, ce qui demande une recharge des crédits image, de ta main.

L'ouverture publique est verrouillée dans le code jusqu'à ces réponses.
