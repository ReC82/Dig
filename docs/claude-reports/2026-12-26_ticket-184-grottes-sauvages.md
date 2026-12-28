# Ticket #184 — Grottes sauvages PvE des Diglings

- Ticket : #184 « [P2][Grottes PvE] Ouvrir les grottes en bêta réelle — Karstos et niveau 2 » — https://github.com/ReC82/Dig/issues/184
- Session DIGORCH du 28/12/2026. Livraisons précédentes : prototype privé (`110a920`) et essai public (`1f71159`), le 26/12 ; leur rapport complet reste dans l'historique Git de ce fichier.

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, `44b48e4`, déployé le 28/12/2026 à 11:44 (Bruxelles). Reste ton essai en jeu. Classement : après lancement.

Déjà livré : l'essai gratuit de la Grotte des Karstos, que tu as validé en entier → Cette session : progression réelle pour tous les inscrits et nouvelle Grotte des Hexlos, niveau 2.

![Niveau 1, niveau 2, combat, attente, nid](ticket-184/apercus-v3.webp)

## 2. Ce qui change

- **Tes vrais Diglings combattent.** Chaque combat coûte 15 d'énergie. Le coût est affiché avant de commencer (« 100 → 85 »), et rien n'est débité si le combat est impossible.
- **L'œuf est réel**, un seul par compte et par grotte. Il va dans l'inventaire puis dans l'incubateur du village.
- **Niveau 2 : la Grotte des Hexlos**, en basalte, avec cinq nouveaux combats. Hexlo est un cloporte qui se met en boule. Attente entre deux étapes : 2 h, contre 1 h au niveau 1.
- **Tout le monde part de zéro.** Les parties et œufs d'essai sont conservés mais ne donnent rien. L'essai n'est plus proposé à l'écran.
- **Sans Digling, on ne peut plus jouer la grotte** : le Digling prêté appartenait à l'essai. L'écran explique comment obtenir le premier œuf.
- **Abandonner** laisse l'étape à refaire et ne rend pas l'énergie ; la fenêtre le dit avant. « Faire une pause » reprend au même tour.

## 3. Test à faire (5 min, puis 1 h d'attente)

1. Recharger → 📦 Collection → Diglings → **Grottes sauvages**. Attendu : grotte niveau 1 à 0 %.
2. Choisir un Digling reposé → « Combattre · ⚡ 15 » → gagner. Attendu : « Étape gagnée ! », 20 %, +10 XP, décompte d'une heure.
3. Fermer, puis ouvrir sa fiche : l'énergie a baissé de 15 (moins ce qui s'est rechargé).
4. Après les cinq étapes : « Recueillir l'œuf », le placer dans l'incubateur, puis « Entrer dans la grotte niveau 2 ».

## 4. Choix faits seul, réversibles

| Choix | Valeur | Pourquoi | Où le changer |
|---|---|---|---|
| Force des Hexlos | 62 à 86 PV, attaque 10 à 12 (Karstos : 52 à 80, 8 à 11) | un cran plus dur, toujours gagnable | `server/wildCaveData.js` |
| Hexlo | épique, feu, herbivore, incubation 24 h | mêmes durée et rareté que Karsto, autre type | panel → 🥚 Diglings |
| Grotte terminée | non rejouable | un seul œuf par compte et par grotte | code |
| Niveau 3 | annoncé « plus tard », sans contenu | aucun niveau inventé ; 4 h puis 8 h déjà réglés | panel → Diglings → 🕳️ Grottes (attentes) |

**Équilibrage simulé** : les deux grottes sont gagnables par toutes les espèces, y compris avec des statistiques à −10 %. Lire les intentions de l'adversaire suffit partout. Attaquer sans réfléchir échoue au dernier combat pour 5 espèces au niveau 1, et 10 au niveau 2.

**Nom Hexlo (#206)** : court, sans accent, identique dans toutes les langues ; recherche web sans collision trouvée. « Vulko » a été écarté, car déjà pris.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 320/320 fichiers, **2494/2494 verts** en 15 min 59 s (arbre `f6f8461ea5d7`) ; preuve réutilisée pour develop et la release. Un premier passage avait 2 échecs : deux contrôles communs ne lisaient pas les fichiers des grottes. Je les ai complétés sans toucher aux assertions ; le jeu n'a pas changé.
- **Règles serveur** (18 tests dédiés) : double clic, deux appareils, reprise hors ligne, œuf unique, énergie insuffisante, Digling occupé, essai jamais converti, OFF du panel respecté.
- **Navigateur** : partie réelle 80/80 (320, 390, PC ; FR/EN/NL/ES), essai 102/102. La phrase du niveau 3 a été reformulée après le parcours réel.
- **GitHub Actions** : success sur la branche `2242ad6` (https://github.com/ReC82/Dig/actions/runs/52275554194), develop `44b48e4` (https://github.com/ReC82/Dig/actions/runs/52278115159) et main `44b48e4` (https://github.com/ReC82/Dig/actions/runs/52278459913).
- **Copie de la base de production** : démarrage sain, `quick_check` ok, ouverture appliquée ; comptes, sauvegardes, classements et données d'essai identiques.
- **Non vérifié** : vrai téléphone ; vraies heures d'attente (temps simulé).

## 6. Déploiement

- `c3c93d8` → `44b48e4` par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261228-114420-pre-deploy-44b48e4.sqlite`.
- Servi : `1.0.0+44b48e4` sur les deux domaines (200), aucune erreur au journal, `quick_check` ok, images des deux grottes servies.
- Données comparées à la sauvegarde : seul un joueur en train de jouer a changé (butin d'expédition récupéré) ; aucune ligne supprimée dans les tables contrôlées, progression d'essai identique.
- Audit des drapeaux : 39 lignes, 0 restreinte, 0 à examiner.

- **Données** : aucune migration. Une espèce et une édition ajoutées ; aucune donnée joueur modifiée.
- **Drapeau (#139)** : `wild_caves` : TEST gratuit → BÊTA RÉELLE, par la décision unique `issue184-wild-caves-real-2026-12-28`. Un OFF du panel est respecté.
- **Retour arrière** : d'abord panel → 🧪 Avant-premières → `wild_caves` sur OFF. Puis `git -C /home/ubuntu/Dig reset --keep c3c93d8` et `sudo systemctl restart dig`, en gardant la base.

## 7. Recette UX (#139, #211)

Tenus, sur captures 320 / 390 / PC : action principale visible sans défiler, coût avant l'action, règles derrière ⓘ, aucun défilement horizontal, aucune étiquette BÊTA/TEST, U13 (visuels définitifs), U14 (boule, œuf, décompte, mouvement réduit). À 320 px, les niveaux passent sur plusieurs lignes et ⓘ Règles demande de défiler.

## 8. API IA (#154)

6 appels `gpt-image-2.5-sunburst`, 6 images retenues au premier essai (Hexlo, sa pose en boule, œuf, carte, arène, nid), **≈ 0,42 USD**. Aucun refus de crédit. Aucun visuel provisoire restant.

## 9. Changelog et Bientôt

- Changelog : `2026-12-28-grottes-reelles`, publié 10 min après la mise en service.
- Bientôt : rien à archiver, l'annonce des grottes avait été remplacée le 26/12.
- Point « nouveau » ajouté sur les grottes (#164).

## 10. Nettoyage et décisions

Supprimés : dossier de session (61,6 Mo), copies de la base de production, worktrees de release et du ticket. Conservés : branche, sauvegardes. Échecs : 0.

Aucune décision en attente. Le niveau 3 attendra ta demande.
