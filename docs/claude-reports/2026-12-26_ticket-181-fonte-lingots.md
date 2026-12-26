# Ticket #181 — Forge : fonte et lingots de fer

- Ticket : #181 « [P2][Village] Forge — activer la fonte et fabriquer des lingots de fer » — https://github.com/ReC82/Dig/issues/181
- Session DIGORCH du 26/12/2026.

## Ouverture publique du 26/12/2026

**EN LIGNE — BÊTA RÉELLE (tous)**, `6625e46`, depuis le 26/12 à 18:00, dans la livraison unique de #182. Vrais minerais et charbon débités, 15 min par lingot,
lots de 1 à 10. Les 7 lingots et stocks de recette sont archivés puis retirés, sans conversion. Détails, test et retour arrière :
[rapport #182](2026-12-26_ticket-182-atelier-artisanat.md). Le reste de ce rapport décrit la recette privée du matin.

## 1. État réel

**Déployé en production `a69f08e` le 26/12/2026 à 07:56** (Bruxelles), **en recette privée pour le compte `lody` seul**, avec des minerais et
des lingots de test. Les autres joueurs voient toujours « Fonte · bientôt » et l'annonce « Bientôt ». L'ouverture publique attend ta
validation du barème, comme le demande le ticket.

## 2. Résultat

L'onglet **Fonte** de la Forge existante est jouable : choisir une quantité, voir les ingrédients, le résultat et la durée, confirmer, puis revenir
chercher les lingots. Rien n'est automatique.

### Barème proposé (à valider)

| Valeur | Proposition | En recette (×60) | Raison |
|---|---|---|---|
| Recette | 3 minerais de fer + 1 charbon → 1 lingot | identique | haut de ta fourchette « 2–3 minerais + 1 charbon » |
| Durée | 15 min par lingot | 15 s | un lot de 10 prend 2 h 30, le temps d'une absence |
| Taille d'un lot | 1 à 10 | 1 à 10 | 30 minerais au plus d'un coup |
| Capacité | 1 lot à la fois | 1 lot | simple à comprendre et à tester |
| Pièces, gemmes, fragments | aucun | aucun | le coût est le minerai |

Tout se règle dans le panel : 🏡 Mon village → Niveaux & forge → 🔥 Fonte de la Forge.

### Simulation (`node tools/balance/smelting-181-sim.js --runs 3`)

Temps de minage manuel pour réunir les ingrédients d'un lingot, sans compter l'Auto-Dig :

| Profil | Fer / h | Charbon / h | 2 fer + 1 | **3 fer + 1** | 3 fer + 2 | 5 fer + 2 |
|---|---|---|---|---|---|---|
| Début (30 m) | 7,7 | 11,4 | 15 min | **23 min** | 23 min | 39 min |
| 122 m | 8,5 | 12,4 | 14 min | **21 min** | 21 min | 35 min |
| 300 m | 4,8 | 7,0 | 25 min | **38 min** | 38 min | 63 min |
| 800 m | 3,5 | 5,2 | 34 min | **51 min** | 51 min | 85 min |

- Le fer est le facteur limitant ; le charbon reste disponible pour l'incubateur et l'alchimie. C'est pourquoi je n'en demande qu'un.
- Usages concurrents du fer, en équivalent lingots : construire la Forge 10, maison niveau 2 environ 7, pioche +1 environ 3.
- Stocks réels au 26/12 : deux joueurs possèdent du fer, 98 et 14 minerais, soit 32 et 4 lingots possibles. Environ 150 minerais ont été obtenus en
  7 jours, dont 106 par l'Auto-Dig hors ligne, soit 50 lingots par semaine au maximum pour tous.
- Limite : très peu de joueurs ont une Forge (une seule en production). Les chiffres réels sont donc indicatifs.

### Règles

- **Pioche et fonte sont indépendantes.** Une amélioration de pioche dure de 4 h à 4 jours : la rendre exclusive bloquerait la fonte pendant ce temps.
  Aucune des deux n'interrompt ni n'efface l'autre.
- Les ingrédients sont débités au lancement, en une seule fois. L'heure du serveur fait foi, jeu fermé compris.
- Un lot prêt attend sans limite, y compris après un changement de saison, et se récupère une seule fois.
- Quantités, durée et version du barème sont figées au lancement : un réglage ne touche pas un lot en cours.
- Une recette en pause refuse les nouveaux lots, mais un lot lancé se récupère toujours.
- Le lingot n'est pas un matériau minable : ni rune, ni bombe, ni vente, ni achat, ni échange.
- La Forge « Pioche », ses recettes et ses bonus n'ont pas changé.

Fichiers principaux : `server/smelting.js` (moteur, réglages, décision), `server/villageRoutes.js`, `server/previews.js` (drapeau `smelting`),
`public/js/village.js` et `public/css/village.css` (écran), `public/admin/smelting-admin.js` (panel), `tools/balance/smelting-181-sim.js`.

## 3. Procédure de test (propriétaire, environ 5 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → toucher la Forge → onglet 🔥 Fonte. Attendu : stock de test 60 fer et 20 charbon.
2. Choisir 2 avec « + », « Fondre ×2 », puis Confirmer. Attendu : le fourneau s'allume, décompte de 30 s.
3. Fermer le jeu, revenir après 30 s. Attendu : pastille 🔥 sur la Forge, « Lingots prêts ! ».
4. « Récupérer ×2 ». Attendu : +2, stock 2 ; actualiser la page ne redonne rien.
5. Onglet ⛏️ Pioche : inchangé. Collection → 🎒 Inventaire : inchangé.
6. Autre compte : la Forge affiche toujours « Fonte · bientôt ».

Stock épuisé : panel → 🏡 Mon village → Niveaux & forge → « Donner un kit de recette ».

Pour les développeurs : `node --test test/smelting-181.test.js` et `test/e2e/smelting-181.e2e.js` (serveur de test, port 3181).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 274/274 fichiers, **2079/2079 verts** en 14 min 04 s (arbre `0b6f47b72162`). Preuve réutilisée pour develop et la
  release, au contenu identique.
- **GitHub Actions** : branche `fc1cc07` success (https://github.com/ReC82/Dig/actions/runs/51910532768) ; develop `a69f08e` success
  (https://github.com/ReC82/Dig/actions/runs/51912029424) ; main `a69f08e` success (https://github.com/ReC82/Dig/actions/runs/51912247931).
- **Version servie** : `1.0.0+a69f08e` sur les deux domaines.
- **Copie de la base de production** : démarrage sain, `quick_check` ok ; seules différences, la nouvelle table et une ligne d'audit du kit de test.
- `test/smelting-181.test.js` (10 tests) : accès, débit unique de tous les ingrédients, rejeu, deux appareils, échéance, retour 30 jours plus tard, refus
  sans débit, réglages versionnés, pause, arrêt d'urgence, réinitialisation, mode public sur base de test, indépendance avec la pioche.
- Parcours Chromium **49/49** : 320 / 390 / PC, FR/EN/NL/ES, double clic, requêtes simultanées, mouvement réduit, mode public simulé, panel.
- **Non fait** : essai sur téléphone réel ; attente réelle de 15 min (l'heure est avancée dans la base de test).
- Limite : le village n'est traduit qu'en FR/EN/NL/ES (déjà le cas avant ce ticket).

**Données des joueurs** : deux tables ajoutées (`village_smelts`, `smelting_settings`) ; aucune donnée existante modifiée.

## 5. Déploiement

- `38800aa` → `a69f08e`, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-075655-pre-deploy-a69f08e.sqlite`.
- Après déploiement : 200 sur les deux domaines, aucun redémarrage automatique, aucune erreur trouvée au journal, `quick_check` ok. Comptes, sauvegardes, saisons,
  classements, ligues, suivi des clics et bâtiments identiques à la sauvegarde. Décision `issue181-smelting-owner-recette-2026-12-26` appliquée une fois.
- **Retour arrière** : panel → 🧪 Avant-premières → `smelting` sur OFF (lots et stocks conservés). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep 38800aa` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `smelting` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js`. Aucun autre changement.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `forge-fonte` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- **Même architecture que le village (#136)** : transactions, clés de requête, révisions et journal existants ; pas de moteur parallèle.
- **Chemin réel déjà écrit et testé**, contrairement aux cultures : après ta validation, l'ouverture se fait dans le panel, sans nouvelle livraison.
- **Lingot déclaré comme ressource non minière**, mécanisme prévu par #136. Il n'entre en circulation que si la fonte devient publique.
- **Contrat pour #182** : `smelting.stockOf(portée, compte)` donne les lingots, de test ou réels.

## 7. Décisions demandées au propriétaire

1. **Valides-tu 3 minerais de fer + 1 charbon, 15 min par lingot, lots de 10 ?** Recommandation : oui ; passer à 2 minerais si la recette paraît trop lente.
2. **Ouvrir la fonte à tous dès cette validation, ou avec l'Atelier de clés (#182) ?** Recommandation : avec #182, car un lingot ne sert encore à rien.

## 8. Reste à faire

- Après validation : drapeau `smelting` sur public (GO + note) et entrée de changelog avec `"replacesSoon": "forge-fonte"`.
- Non commencés, comme demandé : autres métaux, niveaux de fourneau, lingots dans les recettes de la Forge.
- **Défaut préexistant repéré, non corrigé** : dans un village de TEST (bac à sable), une recette à plusieurs matériaux ne débite que le premier, car
  `monuments.adjustStock` utilise la même clé pour tous. Le réel n'est pas concerné. La fonte évite ce chemin.

## API IA

3 appels image, une image par appel, tous réussis et retenus au premier essai : lingot et fourneau éteint (`gpt-image-2.5-flare`), fourneau allumé
(`gpt-image-2.5-sunburst`), soit **≈ 0,22 USD**. Aucun appel texte. Total de décembre (`ai-usage.js`), tous tickets : environ 24,6 USD ; crédits non épuisés.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action principale visible sans défiler (l'illustration de la Forge est retirée sur cet onglet, le fourneau la
remplace), textes courts, règles derrière ⓘ, aucun débordement, visuels IA dans le style Dig (U13), allumage et gain joués une seule fois, mouvement
réduit respecté (U14). Aucun placeholder restant ; la pastille 🔥 de la carte est un pictogramme, comme celles du puits et des cultures.

## Nettoyage

`storage-hygiene.js end-ticket 181 --apply` : dossier de session supprimé (13,1 Mo), 0 échec. Worktree de release, copie de la base et base e2e déjà
supprimés. Le worktree `ticket-181` est retiré après l'intégration de ce rapport.
