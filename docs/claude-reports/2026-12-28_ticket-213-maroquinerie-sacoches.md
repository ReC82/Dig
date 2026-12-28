# Ticket #213 — Maroquinerie : sacoche de récolte et premier équipement des Diglings

> **Dernière mise à jour : 28/12/2026 au soir, `a4aa678`.** La sacoche demande maintenant 3 roseaux ; voir la section datée en fin de rapport. Le texte ci-dessous décrit la première livraison (2 roseaux).

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `7b9c426`

- Ticket : [#213](https://github.com/ReC82/Dig/issues/213) — [P2][Village/Diglings] · classement : **Après lancement**
- Déjà livré : expéditions de 30 min avec bois garanti (#205), catalogue et page Bâtiments (#200, #212) → Cette session : la Maroquinerie, la sacoche de récolte, l'emplacement « Sacoche » sur la fiche des Diglings et +1 bois par expédition.

## 1. Résultat

- **Maroquinerie** : village → marteau → Artisanat. Bâtiment 2×2, un seul par joueur.
- **Sacoche de récolte** : objet permanent, une fabrication à la fois, qui continue hors ligne et se récupère à la main.
- **Port** : sur la fiche d'un Digling, « Mettre » ou « Retirer », sauf pendant une expédition. Une sacoche ne peut être que sur un seul Digling ; retirée, elle revient dans l'inventaire.
- **Effet** : « Sacoche équipée · +1 bois », affiché une fois dans la prévision du butin, pendant le trajet et au retour. Le bonus est fixé au départ.
- **Niviko** : pas d'emplacement ni de bonus, ses expéditions d'événement ne changent pas.
- Aussi ajoutés : repère sur la carte quand la sacoche est terminée, notification du téléphone (catégorie Fabrication, déjà réglable), point « nouveau » sur le bâtiment.

![Fabrication](img/ticket-213/maroquinerie.png)
![Fiche d'un Digling](img/ticket-213/fiche.png)

Fichiers principaux : `server/leather.js`, `server/creatureExplore.js`, `public/js/village.js`, `public/js/creatures.js`, `public/admin/leather-admin.js`.

## 2. Test à faire par le propriétaire (5 min, puis 20 et 30 min d'attente)

1. Recharger → Village → marteau → Artisanat → **Maroquinerie** → Construire (4 000 pièces, 20 pierres, 6 bois).
2. Ouvrir la Maroquinerie → **Fabriquer** → Confirmer (6 bois, 2 roseaux). S'il en manque, le bouton « Envoyer un Digling en chercher » t'y mène ; les roseaux viennent des Rives du lac.
3. Après 20 min : **Récupérer la sacoche** → **Équiper un Digling** → choisir → **Mettre**.
4. Partir en expédition → au retour, « Sacoche équipée · +1 bois » sous le butin.

## 3. Valeurs choisies

| Réglage | Valeur | Raison | Où la changer |
|---|---|---|---|
| Bâtiment | 4 000 pièces, 20 pierres, 6 bois | Ni planche ni lingot : aucun autre atelier nécessaire | Admin → Mon village → catalogue des bâtiments |
| Sacoche | 6 bois, 2 roseaux, 20 min | Matériaux d'expédition, dans les 15 à 30 min demandées | Admin → Mon village → Niveaux & forge → 👜 Maroquinerie |
| Effet | +1 bois par expédition | Demandé dans le ticket, réglable de 0 à 5 | Même carte |

**Simulation** (`node tools/balance/leather-213-sim.js`, 20 000 tirages) :

- Mousselin, que chaque compte peut obtenir : 4 sorties au lac pour réunir une sacoche (médiane), 8 dans 9 cas sur 10. Bâtiment compris : 5 et 9.
- Digling omnivore seul : 9 sorties (médiane), 21 dans 9 cas sur 10. Un carnivore ne trouve pas de roseau.
- Bois par sortie : 3 → 4 en moyenne. La sacoche rend son bois en 6 sorties.
- Avec le repos, au plus 24 sorties par jour et par Digling, donc +24 bois par jour au maximum. Rien d'autre n'augmente.

Il n'y a pas de limite au nombre de sacoches : au-delà d'une par Digling, elles ne servent à rien.

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 317/317 fichiers, **2456/2456 verts** en 15 min 36 s (arbre `d0f29b9f2242`), preuve réutilisée pour `develop` et la release.
- **Nouveaux tests** : 11 (`test/leather-213.test.js`) : place et débit, attente et récupération unique, deux appareils, port par un seul Digling, bonus exact et figé, Niviko et recette exclus, arrêt d'urgence, Digling retiré, réglages, langues. Trois tests existants complétés (nouveau bâtiment, bois comme matériau de construction, notification).
- **Navigateur (Chromium)** : 72 contrôles verts à 320, 390 et PC : construction, fabrication, double toucher, retour hors ligne, port, départ, retour, panel. Atelier et fiche contrôlés en FR, EN, NL et ES.
- **GitHub Actions** : branche `ab724da` success (https://github.com/ReC82/Dig/actions/runs/52197410401) ; `develop` `7b9c426` success (https://github.com/ReC82/Dig/actions/runs/52199407005) ; `main` `7b9c426` success (https://github.com/ReC82/Dig/actions/runs/52199865902).
- **Version servie** : `1.0.0+7b9c426` sur dig.lodygames.com et dig.lodylands.com, réponse 200 ; page d'accueil sans erreur JavaScript, images servies, réglages admin refusés sans jeton.
- **Base de production** : nouvelle version puis retour à `374f2bf` essayés sur une copie, supprimée ensuite. 14 tables (comptes, sauvegardes, classements, inventaire, Diglings, village) identiques avant et après, sur la copie et en production. Sauvegarde vérifiée avant le déploiement, `quick_check` ok.
- **Non vérifié** : un vrai téléphone, la réception de la notification, et une sacoche fabriquée sur un vrai compte en production.

## 5. Sécurité, données et retour arrière

- Débit et lancement dans une seule transaction ; un renvoi ou un second appareil ne débite pas deux fois et ne crée pas deux sacoches.
- La base elle-même refuse deux sacoches sur un Digling, un changement de propriétaire et une suppression.
- Le bonus s'ajoute après les futurs pourcentages (niveau #214), il n'est donc jamais multiplié. Une sortie partie sans sacoche ne peut plus en profiter.
- La fabrication se met en pause d'elle-même si le bonus est réglé à 0 ou si les expéditions ordinaires sont fermées : on ne paie pas un effet absent.
- Tables ajoutées : `leather_settings`, `leather_crafts`, `leather_gear`, `leather_gear_log`. Rien n'est supprimé, rien n'est lié à une saison.
- **Arrêt d'urgence** : Admin → 🧪 Avant-premières → `leather` → OFF. Objets et sorties en cours conservés, retrait toujours possible. À faire avant un retour du code à `374f2bf`, puis masquer « Maroquinerie » dans le catalogue des bâtiments : l'ancien code ne connaît pas le drapeau et la laisserait constructible.

## 6. API IA

2 appels, `gpt-image-2.5-sunburst`, 0,164 USD, aucun échec : le bâtiment et la sacoche, retenus au premier essai.

**À savoir** : le lot d'images du village (#149) était à 2,76 USD sur son plafond de 3, et l'outil a refusé l'image. J'ai ouvert un lot séparé pour ce ticket (`village-213.jsonl`, plafond de 3 USD), comme pour #183, limité à ces deux images. Aucun plafond n'a été relevé et aucun crédit acheté.

## 7. Recette UX

- **Tenus** : actions visibles avant le premier défilement à 320, 390 et PC (U1), aucun badge bêta ni test (U2, U15), aucun défilement horizontal (U16), détails derrière ⓘ, confirmation avant dépense, boutons d'au moins 44 px, illustrations dédiées (U13), animation courte à la récupération, coupée si les animations sont réduites (U14).
- **Non tenu** : à 320 px, le titre de l'écran est coupé (« M… ») par les trois compteurs. Ce défaut touche tous les bâtiments (déjà signalé dans #210) et n'est pas corrigé ici.
- **Italien** : les nouveaux textes de la Maroquinerie s'affichent en anglais, comme le reste du village ; seule la notification est traduite.

## 8. Changelog, Bientôt et drapeaux

- Changelog : `2026-12-28-maroquinerie-sacoches` (nouveauté).
- Bientôt : aucune annonce, la fonctionnalité est livrée active dans la même session.
- Drapeaux : `leather` absent → **public**, ouvert une seule fois par `issue213-leather-beta-public-2026-12-28`. Aucun autre drapeau changé. Audit : 37 lignes, 0 restreinte, 0 à examiner, avant comme après.

## 9. Limites, suites et nettoyage

- Les autres sacoches et le harnais ne sont pas créés ; le modèle de données les accepte.
- Le niveau des Diglings (#214) pourra s'ajouter au même calcul.

**Nettoyage fin de ticket #213** : 4 élément(s) supprimé(s) (628.8 Mo) · libre 21.11 Go → 21.63 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-213-98wQJE (24.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-213/server/data/test-213.sqlite (7.1 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-374f2bf (297.7 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-7b9c426 (299.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-213 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- le worktree du ticket est retiré après l'intégration de ce rapport

---

# Mise à jour du 28/12/2026 (soir) — sacoche à 3 roseaux, source affichée

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `a4aa678` · classement : **Après lancement**

Déjà livré : la Maroquinerie, la sacoche et son essai rapide d'une minute (#219) → Cette session : la sacoche demande **3 roseaux** au lieu de 2, et l'atelier dit où les trouver.

## Résultat

- **Décision appliquée** ([commentaire du 28/12](https://github.com/ReC82/Dig/issues/213#issuecomment-8158118897)) : 6 bois et **3 roseaux**. Durée (20 min), effet (+1 bois) et bâtiment inchangés. Aucun cuir demandé, aucun autre équipement ajouté.
- **Source affichée** quand il manque des roseaux : « Roseaux : Rives du lac · 🌿 Herbivore, 🍽️ Omnivore ». Le serveur la calcule depuis le vrai barème des expéditions. Un lieu découvert en aventure qui donne des roseaux s'y ajoute pour le joueur qui l'a trouvé.
- **Rien de rétroactif** : une fabrication lancée à 2 roseaux se récupère telle quelle, les sacoches existantes ne changent pas. Un écran resté ouvert sur l'ancien coût est refusé sans débit.

![Roseaux manquants, 320 px](img/ticket-213/roseaux-manquants-320.png)

## Disponibilité des roseaux (`node tools/balance/leather-213-sim.js`)

| Digling | Roseaux par sortie au lac | Sorties pour une sacoche (médiane) | Dans 9 cas sur 10 | Médiane avec 2 roseaux |
|---|---|---|---|---|
| Herbivore (Mousselin, offert à chaque compte) | 0,44 | 6 | 11 | 4 |
| Omnivore | 0,19 | 15 | 29 | 9 |
| Carnivore | aucun | — | — | — |

Le bois n'est pas le frein : 3 par sortie en moyenne. Avec 30 min de sortie et 30 min de repos, 6 sorties prennent environ 6 h à un seul Mousselin. Réglage : Admin → Mon village → Niveaux & forge → 👜 Maroquinerie.

## Recette

- **Vérifié automatiquement** : débit exact, écran périmé refusé, ancien ouvrage récupéré, source par régime et expéditions fermées (`test/leather-213.test.js`, 2 tests ajoutés).
- **Recette accélérée (1 min)** : Village → Maroquinerie → « Essayer la sacoche (1 min) ». Stock isolé, aucun gain réel (#219).
- **À voir en jeu (10 s)** : Village → Maroquinerie → coût « 6 bois, 3 roseaux » et, s'il t'en manque, la ligne « Roseaux : Rives du lac ».
- **À l'usage, sans bloquer le ticket** : vraie fabrication, port et +1 bois au retour.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 328/328 fichiers, **2567/2567 verts** en 16 min 25 s (arbre `e233633b92ae`) ; preuve réutilisée pour `develop` et la release, même arbre.
- **Navigateur (Chromium)** : 83 contrôles verts à 320, 390 et PC, en FR, EN, NL et ES. Au premier passage, 2 contrôles ont échoué : le parcours de test touchait le bouton du Camp (#214), placé avant celui de la sacoche. Sélecteur corrigé ; le jeu n'était pas en cause.
- **GitHub Actions** : branche `8e09105` success (https://github.com/ReC82/Dig/actions/runs/52360778816) ; `develop` `a4aa678` success (https://github.com/ReC82/Dig/actions/runs/52363687372) ; `main` `a4aa678` success (https://github.com/ReC82/Dig/actions/runs/52364094487).
- **Version servie** : `1.0.0+a4aa678` sur dig.lodygames.com et dig.lodylands.com, réponse 200, journal sans erreur.
- **Données** : 14 tables (comptes, sauvegardes, classements, inventaire, Diglings, village, sacoches) identiques avant et après, sur une copie de la base puis en production ; `quick_check` ok.
- **Non vérifié** : un vrai téléphone.

## Déploiement et retour arrière

`develop` et `main` : `a4aa678`, déployé le 28/12/2026 à 20:01. Sauvegarde vérifiée : `dig-20261228-200149-pre-deploy-a4aa678.sqlite`. Aucune table ni réglage ajouté : revenir à `35dc147` suffit, le coût repasse à 2 roseaux et rien n'est perdu.

## Divers

- **Choix techniques** : le nouveau coût est le barème par défaut du code, avec un numéro de version augmenté. Un barème enregistré au panel resterait prioritaire ; il n'y en avait aucun en production.
- **Recette UX** : U1, U2, U13, U15 et U16 tenus ; la ligne de source n'apparaît que s'il manque des roseaux. Non tenu, déjà connu : à 320 px, le titre de l'écran reste coupé (« M… »), comme pour tous les bâtiments.
- **Changelog** : `2026-12-28-sacoche-trois-roseaux`. **Bientôt** : aucune annonce, fonctionnalité déjà active. **Drapeaux** : aucun changement.
- **API IA** : aucun appel.
- **Décisions** : aucune décision utilisateur nécessaire.
- **Suites, hors de cette livraison** : le cuir pour des sacoches plus avancées, à relier à #228.

**Nettoyage fin de ticket #213** : 2 élément(s) supprimé(s) (354.1 Mo) · libre 20.57 Go → 20.91 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-213-etNBi1 (23.9 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-a4aa678 (330.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-213 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- le worktree du ticket est retiré après l'intégration de ce rapport
