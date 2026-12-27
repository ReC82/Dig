# Ticket #184 — Grottes sauvages PvE des Diglings

- Ticket : #184 « [P2][Grottes PvE] TEST public — étapes toutes les 1 h et progression par niveau de grotte » — https://github.com/ReC82/Dig/issues/184
- Sessions DIGORCH du 26/12/2026 : prototype privé (`110a920`, matin), puis essai public (`1f71159`, soir). Ce rapport décrit l'état actuel.

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)**, `1f71159`, déployé le 26/12/2026 à 19:15 (Bruxelles). En attente de ta recette. Classement : après lancement.

Tous les inscrits peuvent jouer les cinq combats de la Grotte des Karstos, recueillir un œuf d'essai et le faire éclore. Rien n'est dépensé ni gagné dans leur partie.

![Digling prêté, attente d'une heure, gardienne, éclosion d'essai](ticket-184/apercus-v2.webp)

## 2. Ce qui change

- **Ouvert à tous en TEST**, annoncé sur l'entrée et dans la grotte.
- **1 heure entre deux étapes gagnées**, au lieu du lendemain. Le compte à rebours est réel et l'étape se rouvre sans recharger la page. Aucun délai après une défaite, ni avant l'œuf : environ 4 h pour les cinq combats.
- **Tes 20 % sont gardés.** Ta victoire date de 10 h 54 : la « Galerie basse » est ouverte tout de suite.
- **Une copie de ton Digling combat à sa place.** Elle a sa propre énergie ; le vrai n'est ni fatigué ni bloqué. Un joueur sans Digling reçoit un Mousselin prêté, avec l'explication pour obtenir le sien.
- **L'œuf et l'éclosion d'essai restent dans la grotte** : ni incubateur, ni bestiaire, ni collection.
- **Niveaux de grotte** : recueillir l'œuf termine le niveau 1 (100 %, conservé, non rejouable) et débloque le niveau 2, affiché « À venir ». Une étape et un niveau portent maintenant des noms différents à l'écran.
- **Visuels définitifs** : Karsto, œuf, carte, arène et nid.

### Réglages (panel → 🥚 Diglings → 🕳️ Grottes)

| Réglage | Valeur | Origine |
|---|---|---|
| Attente, niveaux 1 / 2 / 3 / 4 | 1 h / 2 h / 4 h / 8 h | ton arbitrage |
| Énergie par combat | 15 | ton arbitrage |
| Énergie d'essai rendue | 1 par minute, 100 au départ | mon choix : les cinq combats passent sans attendre ; fixé dans `server/wildCaveData.js` |
| Digling prêté | Mousselin, statistiques moyennes | mon choix : la créature commune du premier œuf |

Un changement d'attente s'applique aussi aux attentes en cours. « Lever l'attente » rouvre l'étape d'un compte ; ce bouton reste réservé au panel.

## 3. Test à faire (5 min, puis 1 h d'attente)

1. Jeu (Ctrl+F5) → 📦 Collection → 🎒 Inventaire → 🦎 Diglings → **Grottes sauvages**. Attendu : pastille TEST, 20 %, « Galerie basse » jouable.
2. Choisir l'Opalisse ou Niviko → « Combattre ». Attaquer sur « prend son élan », se protéger sur « coup puissant ! ». Attendu : 40 %, puis un décompte proche de 60:00.
3. Fermer et rouvrir : le décompte continue. Regarder la fiche du vrai Digling : stamina inchangée.
4. Avec un autre compte : même entrée, à 0 %, avec un Mousselin prêté.
5. Après les cinq étapes : « Recueillir l'œuf », « Faire éclore », puis « Grotte niveau 2 débloquée ».

Pour aller plus vite : panel → Grottes → **Lever l'attente**.

## 4. Vérifications

- **Isolation** : la base entière est comparée avant et après un parcours complet (défaite, cinq victoires, œuf, éclosion), pour lody, un inscrit et un joueur sans Digling. Seules les tables de l'essai changent.
- **Rythme** : refus à 0, 31, 59 min et à 1 ms de l'heure, ouverture à 60 min ; minuit, 40 jours d'absence, changement de Digling, horloge du téléphone faussée, horloge du serveur reculée.
- **Ancien verrou** : étape conservée et ouverte une heure après la victoire, même si la date manque.
- **Niveaux** : une grotte de niveau 2 fictive vérifie l'ouverture unique, l'attente de 2 h et la progression séparée.
- **Tests locaux** : profil CRITIQUE, 288/288 fichiers, **2214/2214 verts** en 14 min 41 s (arbre `fc5ff1283a42`) ; preuve réutilisée pour develop et la release, au contenu identique.
- **Parcours Chromium** : 102/102 (320 / 390 / PC, FR/EN/NL/ES, double clic, F5, second appareil, Retour, mouvement réduit).
- **GitHub Actions** : branche `ea8347c` success (https://github.com/ReC82/Dig/actions/runs/51986229191) ; develop `1f71159` success (https://github.com/ReC82/Dig/actions/runs/51988063995) ; main `1f71159` encore en cours à la rédaction, même contenu (https://github.com/ReC82/Dig/actions/runs/51988351195).
- **Copie de la base de production** : démarrage sain, `quick_check` ok, comptes, sauvegardes, classements, créatures, œufs et inventaires identiques.
- **Non fait** : essai sur téléphone réel ; quatre heures d'attente réelles (l'heure est simulée).

## 5. Déploiement

- `6277743` → `1f71159` par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-191539-pre-deploy-1f71159.sqlite`.
- Servi : `1.0.0+1f71159` sur les deux domaines (200), aucun redémarrage automatique, aucune erreur au journal, `quick_check` ok. Comptes, sauvegardes, classements, créatures, œufs et inventaires identiques à la sauvegarde.

- **Données** : une table ajoutée (`wild_cave_trial_fighters`) et une colonne (`wild_cave_progress.hatched_ms`). Aucune donnée joueur modifiée.
- **Drapeau (#139)** : `wild_caves` : privé [lody] → TEST (tous), par la décision `issue184-wild-caves-free-test-2026-12-26`, appliquée une fois. Un OFF du panel est respecté.
- **Retour arrière** : d'abord panel → 🧪 Avant-premières → `wild_caves` sur OFF, car l'ancien code créait un œuf de test dans le stock commun. Puis `git -C /home/ubuntu/Dig reset --keep 6277743` et `sudo systemctl restart dig` (base à conserver).

## 6. Choix faits seul

- L'éclosion d'essai est immédiate : l'incubateur du village est réel et aurait été occupé.
- L'annonce « Bientôt » est archivée par la nouveauté, pour ne pas annoncer comme futur ce qui est jouable. L'ouverture réelle aura sa propre annonce.
- Pas de point rouge « nouveau » : il est réservé aux zones réelles, pas aux essais (#164).
- La progression réelle reste verrouillée dans le code. Elle partirait de zéro, sans rien reprendre de l'essai.
- Un niveau événementiel pourra s'ajouter comme une grotte de plus. Rien n'est développé pour cela.

## 7. Recette UX (#139)

Tenus : action principale visible sans défiler (320 × 640, 390, PC), règles derrière ⓘ, textes courts, cibles tactiles, mouvement réduit, **U13** (visuels définitifs), **U14** (œuf qui remue, éclosion, décompte). Sur PC, la fenêtre reste une colonne centrée.

## 8. API IA (#154)

5 appels `gpt-image-2.5-sunburst`, 5 images retenues au premier essai, **≈ 0,34 USD**. Provenance : `art/creatures/karsto/provenance.json` et journal `caves-184.jsonl` ; outils `generate-visual.js` et `generate-cave.js`. Décembre : ≈ 26,84 USD estimés, aucun refus de crédit en cours.

## 9. Changelog et nettoyage

- Changelog : `2026-12-26-essai-grottes` (« Essaie les grottes sauvages gratuitement »), `replacesSoon: grottes-sauvages`.
- Stockage : supprimés, dossier de session (56,2 Mo) et worktree de release ; worktree du ticket retiré après intégration ; échecs : 0.

## 10. Suite et décisions

Aucune décision nécessaire pour cet essai. Après tes retours, il restera à décider :

1. l'ouverture réelle : œuf réel, quota, grotte rejouable ou non (recommandé : un œuf par compte, sans limite globale, non rejouable) ;
2. le contenu du niveau 2. Je propose une autre roche et une autre espèce, avec cinq à six étapes et des adversaires environ 25 % plus solides.
