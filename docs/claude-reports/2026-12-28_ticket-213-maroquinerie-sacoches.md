# Ticket #213 — Maroquinerie : sacoche de récolte et premier équipement des Diglings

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
