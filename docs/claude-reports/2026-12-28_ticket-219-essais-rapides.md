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

---

# Reprise du 29/12/2026 — l'essai rapide, visible avant de lancer

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)** · SHA `a90ad8e`, en attente de recette. Classement : après lancement.

Déjà livré : les essais d'une minute (Forge, sacoche, camp, cultures…) → Cette session : leur accès passe **avant** le bouton de lancement réel et dit « La vraie durée ne change pas. »

Retour traité : [commentaire du 29/12](https://github.com/ReC82/Dig/issues/219#issuecomment-8192738508). Ta séance en cours (Ripplo) n'est ni touchée ni raccourcie.

## 2. Ce qui change

Le bouton d'essai était tout en bas de l'écran, sous l'aide. Il est maintenant dans un encart bleu, au-dessus du vrai lancement, y compris pendant une activité en cours.

| Écran | Place de l'encart |
|---|---|
| Camp, Maroquinerie, Puits, Ferme, Incubateur | sous l'image du bâtiment |
| Atelier d'alchimie | sous les onglets, essai de l'onglet ouvert |
| Fonderie, Fonte | en haut de l'écran |
| Forge → Pierre | en haut de la fiche |
| Cultures, choix de la graine | en haut de la feuille |
| Parcelle à aménager, fiche de construction | juste avant le bouton |
| Aventures, monde de Niviko | avant les départs |

- Corrigé au passage : en passant de « Mes cultures » à une parcelle, la feuille s'ouvrait déjà défilée et cachait son titre.
- Petit téléphone : l'image du bâtiment est réduite pour que la vraie action reste visible.
- **Inchangés** : durées, coûts, équilibre, travaux en cours, contenu des essais. Aucun fichier serveur modifié, sauf l'annonce joueur.

## 3. Test à faire (environ 1 min)

Recharger → Village → Camp d'entraînement → encart bleu « Essayer le camp (1 min) » → suivre le bouton orange. Attendu : « Niveau 4 atteint ! », puis « Dont +1 bois grâce au niveau 4 ». La séance de Ripplo continue à son rythme.

## 4. Vérifications

**Automatique**
- Tests locaux : profil STANDARD, 106 fichiers sur 347, **964/964 verts** en 3 min 19 s (arbre `51916869aa32`). Preuve réutilisée pour develop et la release. Un premier passage avait 3 échecs : une image interdite sur une annonce de correction (retirée), et deux tests qui comptaient les boutons à leur ancienne place (adaptés).
- GitHub Actions, suite complète : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52577458192) et [develop](https://github.com/ReC82/Dig/actions/runs/52578079449), verdict STANDARD vert. [main](https://github.com/ReC82/Dig/actions/runs/52579007373), même SHA : success.
- Version servie : `1.0.0+a90ad8e` sur les deux domaines.

**Recette accélérée jouée par la session** (Chromium, serveur de test) : camp 13 s, sacoche 9 à 10 s, cultures 25 s, cycles complets.
- Encart entièrement visible sans défiler et placé avant le vrai lancement : contrôlé à 390 px (camp, sacoche, puits) et à 320 px (les mêmes en anglais, néerlandais et espagnol, plus cultures, graine, fiches de construction et incubateur).
- Vraie action du camp et de la sacoche visible sans défiler à 320×568, 320×640, 390 et PC.
- Stock, bâtiments, travaux et sauvegarde réels identiques avant et après les essais.
- Parcours voisins rejoués : Forge, Fonderie, Ferme, graines, potions, parcelles, aventures, Niviko, camp, sacoche.
- Quatre de ces parcours (#188, #203, #213, #227) ont été mis à jour : ils cherchaient le bouton à son ancienne place, ou confondaient des éléments ajoutés depuis par d'autres tickets. Tous finissent verts.

**À observer à l'usage, sans bloquer** : la fin des vraies séances. **Non fait** : essai sur un téléphone réel.

## 5. Déploiement

- `84fa5dd` → `a90ad8e` le 29/12 à 18:50, SHA identique sur `develop` et `main`. Branche : `feature/219-essais-rapides`.
- Copie de la production : 12 tables identiques avant et après démarrage.
- Sauvegarde vérifiée : `dig-20261229-185019-pre-deploy-a90ad8e.sqlite`. Ensuite : 200 sur les deux domaines, `quick_check` ok, aucune erreur au journal. Neuf tables identiques à la sauvegarde ; dans les trois autres, seule une partie en cours a continué, sans perte.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 84fa5dd` puis `sudo systemctl restart dig`.
- **Drapeaux** : aucun changé ; audit bêta : 60 lignes, 0 restreinte, 0 à examiner. **Migration** : aucune.
- **Changelog** : `2026-12-29-essais-rapides-visibles` (🛠️). Aucune annonce Bientôt : rien de nouveau n'est en préparation.

## 6. Choix faits seul

- **Toutes les activités longues ayant un essai**, pas seulement le camp : ta règle est générale.
- **Un encart commun** (`DigQuickTrial.strip`) : les prochains essais auront la même place. Règle ajoutée à `CLAUDE.md`, U17 et `docs/OPERATIONS.md`.
- **« Essayer le Rendement » reste en bas de la fiche Forge** : il ne remplace aucune attente réelle.

## 7. Décisions demandées

Aucune décision nécessaire.

## 8. Reste à faire

Rien de prévu dans ce ticket. L'essai des Aventures, signalé ici le 28/12, a été raccourci depuis dans #188.

## 9. API IA et recette UX

- **API IA** : aucun appel IA.
- **Recette UX** (captures 320 / 390 / PC) : U1, U2, U15, U16 et U17 tenus ; U13 et U14 sans objet (aucun nouveau visuel ni mécanisme). À 320 px, les titres longs du bandeau (« Mon village », « Atelier… », « Maroquinerie ») restent coupés, comme avant.

## 10. Nettoyage

Copie de la base, worktree de release, serveur et bases de test supprimés ; bilan de l'outil dans le commentaire du ticket.

---

# Suite du 29/12/2026 au soir — les essais ne doivent plus s'ajouter au jeu normal

Ticket : [#219](https://github.com/ReC82/Dig/issues/219). Retour traité : [commentaire du 29/12 à 18:41](https://github.com/ReC82/Dig/issues/219#issuecomment-8194355012).

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)**, version servie `1.0.0+a90ad8e`, inchangée. Cette session ne modifie que des règles et de la documentation : rien à déployer.

Déjà livré : les essais d'une minute, puis leur encart au-dessus du vrai lancement → Cette session : la règle qui imposait cet encart est retirée.

**Les boutons vus sur la tablette sont toujours affichés.** Leur déplacement est l'objet de [#269](https://github.com/ReC82/Dig/issues/269), encore à faire.

## 2. Ce qui s'est passé

Le retour est arrivé à 18:41, pendant la session précédente. Celle-ci a déployé `a90ad8e` à 18:50 sans en tenir compte. Ce déploiement répondait au retour de 17:45 (« accès évident avant de lancer »), mais va contre celui de 18:41 : il rend les encarts plus visibles sur les écrans normaux et inscrit cette règle pour les sessions suivantes.

## 3. Ce qui change

- `CLAUDE.md` : aucun nouveau bouton d'essai visible par défaut sur un écran de jeu. L'entrée d'un essai va dans Paramètres → Bêta, ouverte à tous, même sans village.
- `docs/UX-MOBILE.md` (U17) et `docs/OPERATIONS.md` (« Essais rapides ») : même règle, ancien mode d'emploi retiré.
- Inchangés : essais, isolation, durées réelles, accès actuels et état de recette.

## 4. Repères pour #269

Boutons d'essai encore affichés dans le jeu normal :

| Écran | Code |
|---|---|
| « Ton futur terrain », avant l'achat : Fonderie, Forge, Rendement | `public/js/village.js:899-901` |
| « Essais rapides (1 min) », sans village | `village.js`, `_quickAll` |
| Catalogue de construction : fiche d'un bâtiment, et onglet Fabrication sans Forge | `village.js:1098-1099`, `1199-1200` |
| Parcelles et cultures | `village.js:1270`, `1378`, `1605`, `1648` |
| Forge, alchimie, Fonderie et autres bâtiments | `village.js:2029`, `2034`, `2579`, `2789-2790` |
| Diglings, œufs cachés, monde de Niviko | `public/js/creatures.js:737-742`, `770-771`, `1321` |
| Aventures | `public/js/adventures.js:138-139` |
| Sceaux, Survie, Tour | `public/js/seals.js:134`, `survival.js:71`, `tower.js:83` |

Retirer seulement les boutons de « Ton futur terrain » aurait privé les comptes sans village de ces essais : l'entrée dans Paramètres → Bêta doit être livrée en même temps. C'est pourquoi cette session n'a pas fait de retrait partiel.

## 5. Vérifications

- Tests locaux et GitHub Actions : voir le commentaire du ticket. Aucun code de jeu modifié, aucune donnée joueur touchée.
- Pas de nouvel essai en navigateur : aucun écran ne change.

## 6. Test restant

Inchangé (1 min) : Village → Camp d'entraînement → encart bleu « Essayer le camp (1 min) » → suivre le bouton orange. Attendu : « Niveau 4 atteint ! », puis « Dont +1 bois grâce au niveau 4 ». Le chemin changera avec #269.

## 7. Décisions demandées

Aucune. À savoir : #269 est P1 et la file traite d'abord les P1 plus anciens. Pour qu'il passe avant eux, il faut lui donner le label P0.

## 8. Divers

- Changelog joueur : aucun (règles internes seulement). L'annonce `2026-12-29-essais-rapides-visibles` décrit l'état actuel ; #269 devra annoncer le nouvel emplacement.
- Onglet Bientôt : aucune annonce, pas de nouvelle fonctionnalité.
- API IA : aucun appel. Recette UX : aucun écran modifié.
- Classement : après lancement.

---

# Suite du 30/12/2026 — recette dans le vrai jeu d'abord, essais rapides facultatifs

Ticket : [#219](https://github.com/ReC82/Dig/issues/219). Retour traité : [commentaire du 30/12 à 18:13](https://github.com/ReC82/Dig/issues/219#issuecomment-8228604070).

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)** pour les essais rapides, inchangés. Version servie : `1.0.0+c324866`. Cette session change les règles de travail, pas le jeu : rien à déployer.

Déjà livré : les essais rapides, regroupés dans Paramètres → Bêta par #269 → Cette session : ils ne sont plus une étape obligatoire de la recette.

## 2. Ce qui change

- **Nouveau lot autorisé** : mis en ligne en réel après tests automatiques, sauvegarde et retour arrière prêt, sans essai accéléré préalable ni OK intermédiaire.
- **Rapports, commentaires et mails** : le chemin réel et le résultat attendu d'abord ; l'essai rapide ensuite, s'il est utile, et marqué facultatif.
- **Nouvel essai rapide** : créé seulement pour une attente longue ou un scénario dangereux pour les données. Son absence ne bloque plus une livraison.
- **Vue « à essayer »** (`owner-status.js`) : neuf tickets donnent maintenant le chemin réel en premier : #204, #227, #229, #233, #236, #247, #248, #249 et #274. #239 n'est pas touché : sa règle va changer (engrais cumulables).

**Conservé** : espace Bêta et essais existants, durées réelles, tests automatiques des échéances, retours arrière. Les concepts et les activations réservées à une date ou à ta validation restent fermés, par exemple #266 (reset du 04/01).

Fichiers : `CLAUDE.md` (section #219 et rappels #139 et #197), `docs/OPERATIONS.md` (« Essais rapides »), `docs/UX-MOBILE.md` (U17), `test/activity-trials-219.test.js` (titre de la règle).

## 3. Vérifications

- **Tests locaux** : 143/143, profil STANDARD, 14 fichiers sur 375, 36 s.
- **GitHub Actions** : voir le commentaire du ticket.
- Aucun écran, réglage, drapeau ni donnée joueur modifié ; pas d'essai en navigateur.

**Procédure de contrôle** : `node scripts/validate.js`, puis `node scripts/owner-status.js` : chaque essai cité ci-dessus commence par le chemin réel.

## 4. À essayer

Rien de nouveau pour ce ticket. L'ancienne demande (essai du camp en 1 min) est retirée : elle devient facultative. Le camp réel s'observe à l'usage : Village → Camp d'entraînement → récupérer la séance terminée ; attendu, +10 XP pour le Digling.

## 5. Choix faits seul

- **Ticket renommé** : l'ancien titre disait « obligatoires », ce qui n'est plus vrai.
- **Anciens rapports non réécrits** : seule la vue « à essayer » est corrigée.

## 6. Décisions demandées et reste à faire

Aucune décision utilisateur nécessaire. Rien ne reste à réaliser.

## 7. Divers

- **Déploiement** : aucun. **Retour arrière** : annuler le commit de règles sur `develop`.
- **Changelog joueur** : aucun (règles internes). **Onglet Bientôt** : aucune annonce, aucune fonctionnalité nouvelle.
- **API IA** : aucun appel. **Recette UX** : aucun écran modifié.
- Classement : après lancement.
