# #219 — Essais rapides des activités à longue attente

Ticket : [#219 — [P1][Recette/UX] Essais accélérés obligatoires](https://github.com/ReC82/Dig/issues/219)

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)** · déployé en production (SHA `7802a7c`), en attente de recette. Classement : après lancement.

Déjà livré : l'essai rapide du +1 dégât de la Forge (#180) → Cette session : trois essais courts (sacoche, camp d'entraînement, cultures) et la règle permanente.

## 2. Ce qui change

| Essai | Entrée | Étapes | Durée réelle | Essai mesuré |
|---|---|---|---|---|
| Sacoche (#213) | Village → Maroquinerie | fabriquer, mettre, expédition, butin | 50 min | 8 s |
| Camp (#214) | Village → Camp d'entraînement | construire, séance, niveau 4, expédition | 1 h 40 | 13 s |
| Cultures (#171, #172) | Village → Cultures, ou Puits | planter, puiser, arroser, récolter | 4 h 30 | 25 s |

- Les durées mesurées sont celles du navigateur automatique ; à la main, compter moins d'une minute.
- Le bouton « Essayer … (1 min) » apparaît aussi dans la fiche de construction, sans avoir le bâtiment. Sans village, les trois essais sont sous une ligne repliée.
- Le camp prête un Digling au niveau 3, à 10 XP du niveau 4 : une seule séance montre la montée de niveau et le bois en plus.
- **Règle permanente** dans `CLAUDE.md` (section dédiée et rappel dans #139), critère U17 dans `docs/UX-MOBILE.md`, mode d'emploi et liste des essais dans `docs/OPERATIONS.md`.
- Corrigé au passage : à l'ouverture d'un essai, « Entrée » fermait la fenêtre au lieu de lancer l'action. L'essai de la Forge en profite aussi.

**Vraies durées, vrais coûts et vrais travaux : inchangés.**

### Activités déjà couvertes, ou volontairement sans essai

- **Fonderie (#203)** : son essai existant suffit. Un lingot prend 15 s, récupérable pendant que le suivant fond. Il ne montre ni la limite de stock des niveaux 2 à 5, ni leur vitesse.
- **Atelier (#182), grottes (#184)** : cycles validés le 28/12, rien n'est redemandé. L'œuf réel et la grotte de niveau 2 restent à observer en jouant.

## 3. Test à faire (environ 2 min)

1. Recharger → Village → Maroquinerie → « Essayer la sacoche (1 min) » → suivre le bouton orange. Attendu : « Dont +1 bois grâce à la sacoche ».
2. Village → Camp d'entraînement → « Essayer le camp (1 min) ». Attendu : « Niveau 4 atteint ! », puis « Dont +1 bois grâce au niveau 4 ».
3. Facultatif, le vrai cycle est déjà validé : Cultures → « Essayer les cultures (1 min) ». Attendu : 3 à 5 blés.

## 4. Vérifications

**Vérifié automatiquement**
- Tests locaux : profil CRITIQUE, 327/327 fichiers, **2562/2562 verts** en 16 min 14 s (arbre `537a6d6e13c4`). Preuve réutilisée pour develop et la release, au contenu identique. Un premier passage a échoué, en local et sur GitHub : un test exigeait la mention « U1–U16 » dans `CLAUDE.md`, devenue « U1–U17 ». Test mis à jour, puis suite complète relancée.
- GitHub Actions : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52339249066), [develop](https://github.com/ReC82/Dig/actions/runs/52342155761) et [main](https://github.com/ReC82/Dig/actions/runs/52342541969). Le premier run de la branche ([52338338226](https://github.com/ReC82/Dig/actions/runs/52338338226)) reste rouge, sur un SHA remplacé.
- Version servie : `1.0.0+7802a7c` sur les deux domaines.
- Isolation : toute la base est comparée avant et après chaque cycle, pour un compte standard, `lody` et un joueur sans village. Seul l'état de l'essai change. Une vraie fabrication, une vraie séance et une vraie culture en cours restent intactes.
- Même moteur : à tirage égal, l'essai et une vraie expédition donnent le même butin.
- **Vraies échéances sur une copie de la production**, horloge avancée, compte créé dans la copie : sacoche 20 min, séance 1 h, expédition 30 min, seau 30 min et blé 4 h sont refusés juste avant l'heure, acceptés à l'heure, refusés une seconde fois. Le Digling passe bien au niveau 4 et l'expédition compte +1 bois de sacoche et +1 bois de niveau.

**Recette accélérée jouée par la session** : les trois cycles complets dans Chromium à 390 px. Ouverture de chaque essai à 320 px (quatre langues) et sur PC ; retour du téléphone, rechargement, double clic, clavier. Parcours de la Forge rejoué. Aucun échec.

**À observer à l'usage, sans bloquer** : les vraies attentes sur un vrai compte.

**Non fait** : essai sur un téléphone réel.

**Limites** : les essais couvrent un seul palier (sacoche de récolte, séance courte, blé). Les attentes sont ramenées entre 3 et 30 s.

## 5. Déploiement

- `d1634db` → `7802a7c` le 28/12 à 17:59, SHA identique sur `develop` et `main`. Branche : `feature/219-essais-rapides`.
- Sauvegarde vérifiée : `dig-20261228-175949-pre-deploy-7802a7c.sqlite`. Ensuite : 200 sur les deux domaines, `quick_check` ok, aucune erreur au journal, 18 tables de joueurs identiques à la sauvegarde.
- **Aucune migration** : aucune table ni colonne ajoutée.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep d1634db` puis `sudo systemctl restart dig`.
- **Drapeaux** : `satchel_trial`, `camp_trial`, `crops_trial` : absents → **test**. Aucun autre changé. Audit bêta : 41 → 44 lignes, 0 restreinte, 0 à examiner.
- **Couper un essai** : panel → 🧪 Avant-premières → le drapeau → OFF. Le vrai bâtiment n'est pas touché.
- **Changelog** : `2026-12-28-essais-rapides-village`. Aucune annonce Bientôt : l'essai est livré actif, sans annonce préalable.

## 6. Choix faits seul

- **Durées ÷ 720, entre 3 et 30 s**, comme la Forge. Réglable dans `server/quickTrial.js`.
- **Un interrupteur par essai**, pour en couper un sans les autres.
- **Fonctions communes** : tirage d'expédition, effet de la sacoche, effet du niveau et arrosage sont sortis du vrai moteur, qui les utilise aussi. Rien n'est recopié.
- **Pas d'essai pour l'Atelier ni les grottes** : tu as demandé de ne pas redemander les cycles validés.

## 7. Décisions demandées

Aucune décision nécessaire.

## 8. Reste à faire

- **Aventures (#188)** : leur essai gratuit demande encore 2 h par départ. C'est la dernière activité à valider qui dépasse 3 min ; à raccourcir à la reprise de #188. En attendant : panel → Diglings → 🧭 Aventures → « Faire rentrer ».

## 9. API IA et recette UX

- **API IA** : aucun appel, images existantes réutilisées.
- **Recette UX** (captures 320 / 390 / PC relues) : U1 à U17 tenus sur les nouveaux écrans, dont U2 et U15 (aucun texte coupé, aucune étiquette), U13 (aucun visuel provisoire), U14 (animation courte, mouvement réduit respecté). À 320 px, le titre « Mon village » de la carte reste coupé, comme avant.

## 10. Nettoyage

Copie de la production, worktree de release, dossier de session et base de test supprimés ; bilan de l'outil dans le commentaire du ticket.
