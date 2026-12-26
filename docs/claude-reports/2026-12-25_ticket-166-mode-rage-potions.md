# Ticket #166 — Mode Rage manuel + potions Rage I/II/III et récompenses rétroactives de profondeur

Lien : https://github.com/ReC82/Dig/issues/166 · Branche `feature/166-rage` · Rapport du 25/12/2026 (session DIGORCH).

> **Version en service : `d1777c1` (26/12/2026, 17:02)** : Rage naturelle ouverte à tous (BÊTA réelle) ; potions en TEST gratuit pour tous, vraies
> potions gardées mais fermées. Voir la dernière section datée ; elle remplace les mentions contraires des sections plus anciennes.

## 1. État réel

**Déployé en production (SHA ffdd5c3) — activé pour la recette du propriétaire (compte lody), en attente de recette ; ouverture publique après décision sur le barème**

Classement : **Après lancement** (fonction de confort/progression, pas un prérequis du MVP public).

## 2. Résultat — ce que le joueur voit (compte de recette)

Écran **Dig**, sous les PV du bloc, une ligne compacte : emblème (pioche enflammée IA) · fine jauge orange · « Rage 42 % »
· bouton 🧪 potions (stock) · ⓘ (aide repliée, une phrase).

- **Jauge** : chaque coup manuel **à pleine charge qui consomme une charge normale** remplit la jauge (pas les coups
  émoussés, ni les coups gratuits de la pioche économe, ni les coups bridés/suspects, ni Auto-Dig/bombes/clics HUD, ni
  pendant une Rage). Seuil 500 frappes, plafonnée à 100 %, persistante (compte, appareils, saisons), jamais dépensée
  seule.
- **« Activer la rage »** (visible seulement jauge pleine) : Rage de **30 s** mesurée par le serveur (minuterie
  « RAGE 29 s » + rappel « Maintiens 3 s sur le bloc · Rage naturelle : chaque bloc compte au classement »).
- **Pendant la Rage** : **maintenir 3 s** sur le bloc (coffres compris) → fissures incandescentes qui grandissent sur le
  bloc, halo orange, puis éclat + éclats de roche + animation normale de casse ; bloc suivant. Un toucher court reste un
  coup normal. Relâcher avant 3 s, glisser hors du bloc, changer de bloc (Auto-Dig), passer en arrière-plan, changer
  d'appareil ou l'expiration annulent sans rien détruire. Le bloc détruit donne **les récompenses normales du moteur**
  (pièces, matériau, +1 m ; coffre ouvert **une seule fois** avec le tirage déterministe du bloc).
- **Potions** (🧪 → sélecteur) : Rage I 45 s, II 60 s, III 90 s ; « Boire » lance la même Rage **sans vider la jauge** ;
  impossible pendant une Rage active (rien consommé). Icônes IA distinctes (fiole ronde orange / poire rouge cuivrée /
  fiole ornée or-rouge).
- **Paliers de profondeur** : 1 potion I à **100 m**, II à **250 m**, III à **500 m**, **rétroactifs**, une seule fois par
  palier et par compte ; notification « Palier 500 m atteint : Potion de Rage III reçue ! ».

## 3. Changements (fichiers)

- `server/rage.js` (nouveau) : tables en ajout seul (`rage_settings`, `rage_state`, `rage_sessions`, `rage_holds`,
  `rage_breaks`, `potion_stock`, `potion_ledger`, `rage_milestones`, `rage_audit`, déclencheurs anti-modification),
  jauge (`onSave`), activation, maintien serveur (`holdStart`/`breakBlock`), crédits anti-bot (`depthCredit`) et
  classement (`rankCredit`), paliers (`grantMilestones`), réglages, vue admin, outil de recette, décision propriétaire.
- `server/rageRoutes.js` (nouveau) : `GET /api/rage`, `POST /api/rage/{activate,hold,hold-cancel,break,seen}`,
  `GET|PUT /api/admin/rage`, `POST /api/admin/rage/grant`.
- `server/seasons.js` : `validateDepth` ajoute le mètre + PV de chaque destruction Rage (comme les bombes) ;
  `processAntiCheat` accepte **un bloc manuel sans clic par destruction Rage classée**, consommé une fois.
- `server/index.js` (branchement, sauvegarde → `rage` dans la réponse), `server/previews.js` (drapeau `rage`),
  `server/news.js` (annonce Bientôt `mode-rage`), `scripts/beta-flags-audit.js` (exception documentée).
- Client : `public/js/rage.js` (nouveau), `public/js/main.js`, `public/js/save.js`, `public/js/gameState.js`
  (`stats.rageHits`), `public/index.html`, `public/css/style.css` ; `public/assets/rage/*.webp` (4 icônes IA).
- Admin : 🛒 Matériaux, runes & bombes → **🔥 Rage & potions** (`public/admin/rage-admin.js`) : barème réglable, état du
  drapeau, surveillance (activations, destructions classées/non classées, paliers), journal, outil de recette
  (donner des potions / remplir une jauge, journalisé). `docs/admin-navigation.md`.
- Outil : `tools/icons/generate.js --materials <fichier>` (fiches hors catalogue de blocs) ; briefs et provenance dans
  `art/rage/`.
- Tests : `test/rage-166.test.js` (10 tests), `test/e2e/rage-166.e2e.js` (36 contrôles Chromium), mises à jour
  `test/admin-domains-162.test.js`.

## 4. SHA, procédure de test

- SHA sur `develop` : `ffdd5c3` (merge de `066c877`) · branche `feature/166-rage`.
- `npm test` ; `node --test test/rage-166.test.js` ; parcours réel :
  `NODE_ENV=test DB_FILE=test-166.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/rage-166.e2e.js`.

## 5. Vérifications

- Unitaires (base temporaire) : accès off/privé/public/invité ; jauge sans rétro-crédit, bornée par
  max_effective_cps × temps réel, plafond, rebase, aucune recharge en Rage ; activation (jauge pleine, idempotence,
  refus si une Rage est active **sans consommer la potion**, autre appareil refusé) ; maintien **3 s complet accepté,
  2,9 s refusé**, rejeu idempotent, bloc déjà détruit (Rage ou bombe) refusé, relâchement obligatoire entre deux blocs,
  bloc changé pendant le maintien, fin après expiration refusée, coffre accepté, bloc festif refusé, duel PvP refusé ;
  potions (stock, durée par niveau, jauge intacte, non classées) ; paliers 0/1/2/3, une seule fois, fermé → rien puis
  attribution à l'ouverture sans doublon ; classement : `processAntiCheat` refuse un bloc sans clic sans Rage, accepte
  **exactement un** bloc par destruction Rage naturelle, jamais deux ; crédit anti-bot mètre + PV une fois ; réglages
  bornés et journalisés ; outil de recette.
- Chromium réel 320×640 / 390×844 (tactile CDP) / PC 1280×900 (souris) : 36/36 OK (jauge prête, activation 30 s,
  fissures pendant le maintien, maintien 2 s → rien, maintien 3 s → un bloc + un bloc manuel, toucher court = coup
  normal, potion grisée pendant la Rage et conservée, aucun débordement, aucune erreur console).
- `npm test` complet : 1 899/1 899 sur la branche (sans fichier de clé IA, `HOME=$(mktemp -d)`) et sur le SHA de release
  `ffdd5c3` ; GitHub Actions `develop` ffdd5c3 : **success** (https://github.com/ReC82/Dig/actions/runs/51698457205).
- Copie de la base de production : démarrage `NODE_ENV=production` sur la copie, `/health` + `/api/version` OK, décision
  appliquée une fois (`rage` → privé `lody`), empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques, `quick_check` ok ; sur la copie, lody (profondeur prouvée 737 m) reçoit I+II+III une
  seule fois, un autre compte rien. Copie supprimée.
- Impact données joueurs : **tables ajoutées seulement**, aucune colonne/table existante modifiée, aucune sauvegarde
  réécrite. Le compteur `stats.rageHits` est un nouveau champ de la sauvegarde (absent = 0).

## 6. Déploiement

- **Déployé** : `ffdd5c3` (avance rapide de `main` ee27b87 → ffdd5c3, `scripts/deploy.sh` de la release).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261225-021829-pre-deploy-ffdd5c3.sqlite`.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+ffdd5c3` ;
  journal sans erreur ; `quick_check` ok ; empreintes joueurs identiques à la sauvegarde ; décisions
  `issue166-rage-owner-recette-2026-12-24` (drapeau `rage` : off → **privé [lody]**) et `issue166-soon-mode-rage-2026-12-25`
  (annonce Bientôt « Le mode Rage » publiée) appliquées une fois ; `/api/rage` → 401 sans session, `js/rage.js` et les
  icônes → 200.
- Drapeaux (`beta-flags-audit.js`) : avant 18 lignes, `rage` absent ; après 19 lignes, `rage` privé « lody seul » avec
  exception documentée, 0 à examiner.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep ee27b87` + `sudo systemctl restart dig` (aucune migration à
  défaire : tables ajoutées seulement) ; ou simplement drapeau `rage` → OFF dans 🧪 Avant-premières (stocks et jauges
  conservés).

### Recette du propriétaire (compte lody)

1. Ouvre Dig (onglet ⛏). Sous les PV du bloc : la ligne Rage. Si tu es descendu à 500 m ou plus (profondeur retenue par
   le serveur), trois notifications « Palier … m atteint : Potion de Rage I/II/III reçue ! » apparaissent et le bouton 🧪
   affiche 3. Attendu : une seule fois, même après F5 ou sur un autre appareil.
2. Mine à la main : la jauge monte (environ 500 coups à pleine charge). Pour tester vite : panel → 🛒 Matériaux, runes &
   bombes → 🔥 Rage & potions → « Outil de recette » → compte `lody`, cocher « Remplir la jauge » (journalisé).
3. « Activer la rage » → « RAGE 30 s ». Maintiens le doigt **3 s** sur le bloc : fissures incandescentes puis le bloc
   éclate ; récompense normale ; le bloc suivant arrive. Relâche avant 3 s : rien ne se passe. Essaie aussi sur un coffre.
4. Pendant la Rage, ouvre 🧪 : « Boire » est grisé. Après la fin, bois une Rage II : « RAGE 60 s », la jauge ne bouge pas,
   le rappel indique « blocs hors classement ».
5. Classement de la saison : +1 bloc manuel par bloc détruit pendant la Rage naturelle (pas pendant une potion).

## 7. Choix techniques faits seul (barèmes réversibles, panel 🔥 Rage & potions)

- **Barème de recette** (valeurs du ticket) : seuil 500 frappes, Rage naturelle 30 s, maintien 3 000 ms, potions
  45/60/90 s, paliers 100/250/500 m, extension VIP 45 s **non branchée** (`vipEnabled` = non : aucun VIP réel n'existe ;
  si activée, elle ne joue que pour un droit VIP **réel**, jamais de TEST, et la portion > 30 s n'est jamais classée),
  potions non classées (`potionsRanked` = non). Tout est réglable dans le panel, journalisé.
- **Drapeau `rage` en mode privé `lody`** (décision appliquée une fois au démarrage `issue166-rage-owner-recette-2026-12-24`) :
  le ticket demande explicitement une recette du propriétaire sur son compte puis une validation ciblée du barème avant
  l'ouverture publique ; c'est une exception documentée à la règle #139 (« plus d'avant-première lody seul »), inscrite
  dans `EXCEPTIONS` de `beta-flags-audit.js`. En privé/pilote la Rage est **réelle** pour les comptes listés (comme les
  échanges #93) — pas de bac à sable : potions et paliers attribués au vrai compte, sans doublon lors du passage public.
- **Jauge** : compteur client cumulatif `stats.rageHits` (coups `strike.full && !strike.saved`, non suspects, hors Rage),
  le serveur n'accepte que l'écart, borné par `max_effective_cps` × temps réel (fenêtre ≤ 120 s) ; premier passage = référence
  sans rétro-crédit ; l'excédent est perdu (anti-farm). Pioche émoussée (#71/#145) : coups à 1 dégât **non comptés** ;
  pioche économe : coups gratuits **non comptés** ; règle de la pioche inchangée.
- **Maintien horodaté par le serveur** (`/hold` puis `/break` ≥ 3 000 − 80 ms de gigue) : 2,9 s est refusé ; le client
  envoie la sauvegarde avant le maintien (bloc vérifié comme pour les bombes) ; fin client ≥ 3 s après l'accusé serveur
  (le maintien réel fait donc 3 s + la latence d'envoi, ~0,1–0,3 s).
- **Classement** : pas de clic artificiel — `processAntiCheat` reçoit une allocation « bloc sans clic » égale au nombre de
  destructions Rage naturelles classées enregistrées par le serveur, consommée une seule fois. Les destructions Rage ne
  sont **jamais** « finies à la main » (`handFinalBlocks`) : premier œuf, édition fondatrice et œufs (#135/#153/#163)
  exclus. Les blocs festifs (#103) sont refusés.
- **Interactions** : bombe et Rage sur le même bloc impossibles (index serveur) ; Auto-Dig qui détruit le bloc pendant le
  maintien → maintien annulé ; rune active (#144) → le bloc transformé est compté une fois comme pour une casse normale ;
  aucune charge de pioche consommée par la destruction Rage ; inventaire via `minedByType` comme une casse normale ;
  coffres : tirage déterministe du bloc, jamais de second tirage ; anti-bot : mètre + PV crédités une fois (seaux #9,
  budgets #25/#77), duel PvP et vérification anti-bot bloquent la Rage.
- **Rendu** : calque enfant `.rage-crack` (SVG de fissures orangées, halo croissant) pour ne pas perturber
  l'enchaînement `anim-break` du bloc ; éclat 0,5 s ; emblème qui pulse pendant la Rage ; `prefers-reduced-motion` :
  aucune mise à l'échelle/pulsation. Pas de pop-up « BOUM » par bloc (seuls « Rage activée » et « Rage terminée »).

### Simulation et impact (pour la décision d'ouverture publique)

- 30 s de Rage = **au plus 10 blocs** (3 s chacun), **7–8 en pratique** (relâcher/re-poser, envoi de la sauvegarde,
  animation de casse ~0,4 s). Potions : I ≤ 15, II ≤ 20, III ≤ 30 blocs.
- Remplir la jauge = 500 coups à pleine charge ≈ 60–100 s de minage actif à 5–8 coups/s ; avec la pioche à charges
  (réserve 5 000), cela consomme 10 % de la réserve.
- Gain par cycle : un bloc qui demande H coups à la main prend H/6 s. Profondeur basse (H ≈ 5–20) : la Rage n'accélère
  presque pas (3 s par bloc ≥ temps normal). Grande profondeur (H ≈ 100+, ≥ 15 s par bloc) : 8 blocs en 30 s au lieu de
  ~2 → la Rage aide surtout les joueurs profonds. Classement : 500 coups donnent normalement 500/H blocs ; la Rage
  ajoute ~8 blocs classés par cycle (≈ +80 % pour H = 50, ≈ +160 % pour H = 100).
- Économie : récompenses normales par bloc (pièces/matériaux/coffres) ; pas de pièces créées hors moteur.
- **Réglage prudent proposé pour l'ouverture publique** : garder 500 frappes / 30 s / 3 s, potions non classées, et
  surveiller 1 semaine (panel : destructions classées par joueur) ; si l'écart de classement est trop fort, passer le
  seuil à 750.

### API IA

4 appels image (une image par appel, aucun nouvel essai) `gpt-image-2.5-sunburst`, référence DA pierre :
Potion I, II, III et emblème Rage — 4 × 0,0819 = **0,33 USD** estimés (provenance `art/rage/*/generation.json`).
`node tools/icons/ai-usage.js` après la session : « 2026-12 : 14.59 USD estimés — aucun garde-fou mensuel local · aucun
refus insufficient_quota en cours » (14.26 USD avant).

### Recette UX (U1–U14)

- Tenus : ligne Rage d'une hauteur (≈ 30 px) sans masquer bloc, PV, charges ni « Doubler » à 320/390/PC ; aide derrière ⓘ ;
  cibles ≥ 30 px (bouton Activer ≈ 44 px de large) ; contraste orange sur fond sombre ; 4 langues (FR/EN/NL/ES) ; icônes IA
  propres pour les 3 potions et l'emblème (U13) ; animation contextuelle courte sur le bloc, sans pop-up par bloc,
  `prefers-reduced-motion` respecté (U14) ; aucune erreur console ; aucun débordement horizontal.
- Limites : à 320 px, le sélecteur de potions ouvert pousse la ligne des charges sous le bouton (fermé par défaut) ; la
  minuterie se rafraîchit 4×/s pendant la Rage (léger, mais pas de mode basse consommation dédié).

## 8. Décisions demandées au propriétaire

1. **Classement des potions et de l'extension VIP** : (a) hors classement (réglage actuel) ou (b) classées. Les potions
   viennent aujourd'hui des mêmes paliers pour tous, mais une future vente/fabrication créerait un avantage acheté.
   Recommandation : **(a)** ; l'extension VIP reste hors classement dans tous les cas.
2. **Ouverture publique** après ta recette : garder le barème 500 frappes / 30 s / 3 s / 45-60-90 s / 100-250-500 m ?
   Recommandation : oui, puis réévaluer après une semaine. L'ouverture = drapeau `rage` → public (GO + note) dans
   🧪 Avant-premières ; la nouveauté du changelog (`replacesSoon: "mode-rage"`) sera ajoutée à ce moment.

## 9. Reste à faire

- Après GO : passage public + entrée de changelog joueur (`replacesSoon: "mode-rage"`) + point « nouveau » si pertinent.
- Hors périmètre (registre #161) : atelier des potions, ingrédients, autres effets, VIP commercial.

## Nettoyage fin de ticket (#138)

**Nettoyage fin de ticket #166** : 2 élément(s) supprimé(s) (190.7 Mo) · libre 23.54 Go → 23.72 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-166-Kuq1eI (10.5 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-166 (180.1 Mo)
- worktree de release `release-ffdd5c3` retiré ; copie de la base de production et base de test supprimées ; serveurs de
  test (3101, 3122) arrêtés. Branche `feature/166-rage` conservée.

---

# Mise à jour du 26/12/2026 — retours du propriétaire du 25/12 (potions non achetables, œufs fossiles)

## A. État réel

**Déployé en production (SHA 81d5597) — en attente de recette sur le compte lody.** Rage toujours privée : aucun passage public
(le GO du 25/12 15:26 l'exclut). Classement : **Après lancement**.

## B. Résultat

1. **Potions jamais achetables** (25/12 15:23) : c'était déjà le cas, c'est maintenant verrouillé par un test. Les seules
   origines d'une potion sont un palier de profondeur ou l'outil de recette admin. Tes trois potions de palier (100/250/500 m)
   sont intactes. Aucune recette d'alchimie ajoutée (#169).
2. **Rage naturelle → même jet fossile de 10 % dès 250 m** (GO du 25/12 15:26) : la règle avait été livrée par #177 (`0040c89`)
   et n'a pas été refaite. En la testant par la vraie chaîne serveur (activation → maintien → destruction → sauvegarde),
   **un défaut a été trouvé et corrigé** : si deux sauvegardes arrivaient à moins de 3 s d'intervalle, le jet pouvait être perdu
   sans trace. Cas rare avec le jeu officiel ; aucun joueur touché : les 34 destructions enregistrées avant cette session
   datent d'avant #177 et aucune ne visait un légendaire.
3. **Toujours exclus** : potions I/II/III, extension VIP, bloc transformé par une rune, bombe, Auto-Dig. Taux, quotas, limite d'un
   œuf par édition, casse manuelle et classement : inchangés.

## C. Changements (fichiers)

- `server/creatures.js` : une destruction de Rage naturelle n'est plus bornée par l'écart « matériau validé » de la même
  sauvegarde (ce compteur avance une sauvegarde avant le bloc manuel quand l'anti-autoclic reporte sa décision). En
  contrepartie, chaque destruction est vérifiée : type de bloc publié et possible à cette profondeur. Un bloc de Rage qu'un
  client modifié déclarerait aussi « fini à la main » ne compte qu'une fois.
- `server/rage.js` : commentaire de règle (potions jamais achetables).
- `test/rage-fossil-166.test.js` (nouveau, 8 tests) : jet unique, sauvegardes rapprochées, double déclaration, chaque légendaire
  publié à sa profondeur et trop tôt, potions/VIP/rune/bombe, maintien court, expiration, autre appareil, rejeu, 249/250 m,
  origines des potions. Sans le correctif, le test « sauvegardes rapprochées » échoue.

## D. Vérifications

- **Tests locaux** : profil CRITIQUE, 268/268 fichiers, **2013/2013 verts** en 13 min 53 s (arbre `c44b7117bd88`) ; preuve réutilisée
  pour `develop` et la release (arbre identique).
- **GitHub Actions** : branche `f7460a8` success (https://github.com/ReC82/Dig/actions/runs/51881253338) ; `develop` `81d5597`
  success (https://github.com/ReC82/Dig/actions/runs/51882772208) ; `main` `81d5597` : success (https://github.com/ReC82/Dig/actions/runs/51883742582).
- **Copie de la base de production** : démarrage, `/health` et `/api/version` corrects, `quick_check` ok, empreintes identiques
  (comptes, sauvegardes, classements, saisons, ligues, suivi des clics, Rage, potions, paliers, œufs). Copie supprimée.

- Impact sur les données : aucun changement de schéma, aucune donnée réécrite.
- Non vérifié : pas de parcours navigateur ni de nouvel essai Chromium (aucun fichier client modifié) ; obtention réelle d'un
  œuf en jeu pendant une Rage, à cause du hasard (10 %).

## E. Déploiement

- `cb300ca` → **`81d5597`** par `scripts/deploy.sh` ; sauvegarde vérifiée
  `~/backups/dig/dig-20261226-032540-pre-deploy-81d5597.sqlite`.
- Après : 200 et `1.0.0+81d5597` sur les deux domaines, journal sans erreur, `quick_check` ok, empreintes identiques à la sauvegarde.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep cb300ca` puis `sudo systemctl restart dig` (aucune migration).

## F. Recette (compte lody)

1. Dig → « Activer la rage » (jauge à remplir au besoin : panel → 🛒 Matériaux, runes & bombes → 🔥 Rage & potions → Outil de recette).
2. Maintiens 3 s sur un bloc, puis sur un coffre : il éclate une fois, récompense normale, +1 bloc classé.
3. Sous 250 m, sur un bloc légendaire (diamant, émeraude, fer météorique, cristal ancien) : 1 chance sur 10 d'œuf, comme à la main.
4. Bois une potion : mêmes destructions, mais ni classement ni œuf. Boutique : aucune potion de Rage en vente.

## G. Choix faits seul

- Correctif limité à la Rage. La casse manuelle suit la même mécanique de sauvegardes et pourrait, dans le même cas rare, perdre
  un jet : elle relève de #177 et n'a pas été modifiée (signalé, non corrigé).
- Classement : potions et extension VIP restent hors classement (« aucun changement de classement déjà appliqué », 25/12).
- Changelog joueur : aucune entrée (Rage non publique). Bientôt : « Le mode Rage » reste affichée. API IA : aucun appel.
  Recette UX : aucun écran modifié. Drapeaux : `rage` privé (lody) avant et après, 21 lignes, 0 à examiner.

## H. Décision demandée

1. **Ouverture publique après ta recette** : garder 500 frappes / 30 s / 3 s, potions 45/60/90 s, paliers 100/250/500 m ?
   Recommandation : oui, avec un bilan après une semaine.

## I. Reste à faire

- Après GO : drapeau `rage` public et entrée de changelog (`replacesSoon: "mode-rage"`).
- Fabrication des potions : #169 / #161, séparément.

## Nettoyage fin de ticket du 26/12 (#138)

**Nettoyage fin de ticket #166** : 2 élément(s) supprimé(s) (189.2 Mo) · libre 23.19 Go → 23.37 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-166-ITTWgI (68 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-166 (189.1 Mo)
- worktree de release `release-81d5597` retiré, copie de la base supprimée, serveur de test (3122) arrêté.

---

# Mise à jour du 26/12/2026 (après-midi) — Rage naturelle ouverte à tous, potions classées mais sans œuf

## A. État réel

**Déployé en production (SHA `dba478b`) — Rage naturelle ACTIVE pour tous les inscrits, en attente de recette.**
Classement : **Après lancement**.

## B. Résultat

Deux décisions du propriétaire du 26/12 sont appliquées (09:38 : ouverture ; 10:01 : classement des potions).

1. **La Rage naturelle est ouverte à tous les inscrits** : 500 coups à pleine charge, activation volontaire, 30 s, maintien de 3 s
   (coffres compris). +1 bloc classé, et le même jet de 10 % que la casse à la main sur un légendaire naturel dès 250 m. Pas les invités.
2. **Un bloc détruit pendant une potion de Rage compte au classement** : +1 bloc, +1 m, matériau normal, une seule fois. Aucun score
   passé n'est recalculé.
3. **Une potion ne donne jamais d'œuf fossile**, même si le bloc est classé.
4. **Les potions restent en recette privée** (compte lody). Les autres joueurs n'en voient aucune et ne reçoivent aucun palier. Les trois
   potions de lody sont conservées.
5. L'extension VIP reste débranchée et hors classement. Aucun achat, aucune fabrication.

## C. Changements

- `server/rage.js`, `server/previews.js` : deux drapeaux. `rage` = Rage naturelle ; `rage_potions` = potions et paliers. `rage` sur OFF ferme
  aussi les potions. Décision `issue166-natural-rage-public-2026-12-26`, appliquée une seule fois ; un OFF fait au panel est respecté.
- `server/creatures.js` : l'œuf dépend de la source (jauge ou potion), jamais du seul fait d'être classé. Un client modifié qui
  déclarerait un bloc de potion « fini à la main » n'obtient pas de jet non plus.
- `public/js/rage.js` : bouton des potions masqué sans accès ; pendant une potion, « Classement : oui. Œuf fossile : non. » (FR/EN/NL/ES).
- **Défaut trouvé avant l'ouverture et corrigé** : pendant une Rage, chaque toucher court envoyait une sauvegarde et un maintien au
  serveur. En tapant vite, un joueur pouvait atteindre la limite de requêtes et voir son maintien refusé. Un toucher de moins de 180 ms
  n'envoie plus rien, et la Rage a son propre compteur (`server/rateLimits.js`, 90 par minute).
- La jauge ne se redessine plus à chaque coup, seulement à chaque pour cent gagné.
- Panel 🔥 Rage & potions : état des deux drapeaux et règles à jour. Fiche joueur (#118) : les potions classées sont comptées parmi les
  blocs manuels, plus parmi les blocs spéciaux.

## D. SHA et procédure de test

- `develop` : `dba478b` · branche `feature/166-rage`.
- `node --test test/rage-166.test.js test/rage-fossil-166.test.js test/rage-opening-166.test.js` ; navigateur : `test/e2e/rage-166.e2e.js`
  (serveur de test sur le port 3101).

## E. Vérifications

- **Tests locaux** : profil CRITIQUE, 284/284 fichiers, **2174/2174 verts** en 14 min 29 s (arbre `6225fe7a8b9e`) ; preuve réutilisée pour `develop` et la
  release (arbre identique).
- **GitHub Actions** : branche `1194005` success (https://github.com/ReC82/Dig/actions/runs/51952918063) ; `develop` `dba478b` success
  (https://github.com/ReC82/Dig/actions/runs/51954558679) ; `main` `dba478b` success (https://github.com/ReC82/Dig/actions/runs/51954838013).
- **Navigateur réel (Chromium 320 / 390 / PC)** : 48/48 : maintien de 2 s sans effet, maintien de 3 s = un bloc et un bloc manuel, rafale de
  12 touchers courts = aucun appel de maintien, potion classée, compte sans accès aux potions = jauge seule.
- **Copie de la base de production** : démarrage, `/health` et `/api/version` corrects, `quick_check` ok, empreintes identiques sur 13 tables. Les 8 comptes ont
  accès à la Rage, seul lody a accès aux potions, aucun palier attribué à un autre compte. Copie supprimée.
- Données des joueurs : aucun changement de schéma, aucune sauvegarde ni aucun score réécrit.
- **Non vérifié** : téléphone réel ; gain réel d'un œuf pendant une Rage (hasard de 10 %) ; effet sur l'écart entre joueurs au classement.

## F. Déploiement

- `bbb9364` → **`dba478b`** le 26/12 à 14:32 par `scripts/deploy.sh` ; sauvegarde vérifiée
  `~/backups/dig/dig-20261226-143159-pre-deploy-dba478b.sqlite`.
- Après : 200 et `1.0.0+dba478b` sur les deux domaines, journal sans erreur, `quick_check` ok, empreintes identiques à la sauvegarde,
  décision appliquée une fois, nouveauté publiée et annonce Bientôt archivée.
- **Retour arrière** : le plus simple est `rage` → OFF dans 🧪 Avant-premières (jauges et potions conservées). Pour le code : d'abord remettre
  `rage` en privé (lody), car l'ancienne version ouvrirait aussi les potions à tous, puis `git -C /home/ubuntu/Dig reset --keep bbb9364` et
  `sudo systemctl restart dig`.

## G. Test à faire en jeu (5 min)

1. Avec un **autre compte que lody** : une jauge « Rage » apparaît sous le bloc, sans bouton de potion. Elle monte avec les coups à pleine
   charge. Pour aller vite : panel → 🛒 Matériaux, runes & bombes → 🔥 Rage & potions → Outil de recette → ce compte → « Remplir la jauge ».
2. « Activer la rage », puis maintiens 3 s sur un bloc et sur un coffre : chacun éclate une fois, +1 bloc classé dans Saison.
3. Tape vite pendant la Rage : ce sont des coups normaux, sans message d'erreur.
4. Avec **lody**, bois une potion : « Classement : oui. Œuf fossile : non. », puis +1 bloc classé par bloc détruit.

## H. Choix faits seul

- **Deux drapeaux** plutôt qu'un réglage : tu peux fermer ou ouvrir les potions sans toucher à la Rage, dans 🧪 Avant-premières.
- **Toucher court = moins de 180 ms** : le maintien réel dure donc environ 3,2 s au lieu de 3 s, plus le délai du réseau. Constante `TAP_MS`.
- **Classement des potions** : réglage « Potions classées » du panel, désormais actif par défaut ; il est fixé au moment où la potion est bue.
- Un compte sans accès à qui l'outil de recette donnerait une potion la garde en stock, sans pouvoir l'utiliser.

## I. Sections obligatoires

- **Changelog joueur** : `2026-12-26-mode-rage` (nouveauté, 4 langues), publié 10 min après la mise en service. Il ne parle pas des potions.
- **Bientôt** : « Le mode Rage » est archivé par cette entrée (`replacesSoon`). Pas d'annonce pour les potions : leur obtention n'est pas validée.
- **Point « nouveau »** : aucun, la Rage n'est pas un nouvel écran.
- **Drapeaux** : `rage` privé (lody) → **public** ; `rage_potions` (nouveau) → **privé (lody)**, exception documentée.
- **API IA** : aucun appel. **Recette UX** (captures 320 / 390 / PC relues) : tenus — une seule ligne sous le bloc, aide repliée derrière ⓘ, aucun
  débordement, icône et animation existantes (U13/U14). Limite : pendant une potion, le rappel passe sur deux lignes.

## J. Décisions demandées

Aucune décision utilisateur nécessaire.

## K. Reste à faire

- Bilan du classement après une semaine d'ouverture : la Rage avantage surtout les joueurs profonds (environ 8 blocs classés par jauge, §7).
  Si l'écart est trop fort, le seuil de 500 coups se règle dans le panel.
- Ouverture des potions : quand leur obtention ou leur fabrication sera validée (#161 / #169).

## Nettoyage fin de ticket du 26/12, après-midi (#138)

**Nettoyage fin de ticket #166** : 2 élément(s) supprimé(s) (244.1 Mo) · libre 22.39 Go → 22.62 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-166-xskoHK (1.4 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-166 (242.8 Mo)
- worktree de release `release-dba478b` retiré, copie de la base et base de test supprimées, serveurs de test (3101, 3122) arrêtés.

---

# Mise à jour du 26/12/2026 (fin d'après-midi) — essai gratuit des potions, ouvert à tous

## A. État réel

**EN LIGNE — TEST GRATUIT (tous) : essai des potions de Rage. EN LIGNE — BÊTA RÉELLE (tous) : Rage naturelle, inchangée.**
Déployé en production (SHA `d1777c1`), en attente de recette. Classement : **Après lancement**.

## B. Résultat

Ta demande du 26/12 (coordination #139) est appliquée : les potions ne sont plus réservées à lody.

- À côté de la jauge de Rage, une fiole marquée **TEST** ouvre une **mine d'essai** en plein écran.
- Le joueur y a trois potions d'essai (45, 60 et 90 s). Il en boit une, puis maintient 3 s sur un bloc ou un coffre pour le détruire. Les
  touchers courts sont des coups normaux. « Reprendre des potions » en redonne, gratuitement et sans limite.
- L'essai a ses propres blocs, sa pioche, ses potions et sa minuterie, pour chaque compte. Il ne touche **ni la partie, ni le vrai bloc** :
  aucun débit et aucun gain. Un coffre d'essai est vide, et l'écran le dit.
- **Tes trois potions sont intactes.** Elles ne peuvent plus être bues pour l'instant, par toi comme par les autres : leur usage réel attend que
  leur obtention soit validée. L'aide de l'essai rappelle à leur propriétaire qu'elles sont gardées.
- Règle future inchangée : un bloc détruit sous potion comptera au classement et ne donnera jamais d'œuf fossile.

Il n'existait aucune simulation de minage. J'en ai créé une vraie : les blocs sont tirés du catalogue publié avec les probabilités et la
résistance de leur profondeur, et la durée et le maintien sont contrôlés par le serveur, comme pour la vraie Rage.

## C. Changements

- `server/ragePotionTest.js` (nouveau) : règles de la mine d'essai. Une seule ligne écrite par compte, dans le bac à sable de #131.
- `server/rage.js` : en mode TEST, les potions réelles et les paliers sont fermés à tous. Décision `issue166-potions-free-test-2026-12-26`,
  appliquée une seule fois ; un OFF fait au panel est respecté.
- `server/rageRoutes.js`, `server/rateLimits.js` : routes `/api/rage/test…`, avec leur propre limite de requêtes. Un essai n'entame donc jamais
  celle de la vraie Rage.
- `public/js/rageTest.js`, `public/css/rage-test.css` (nouveaux), `public/js/rage.js` : écran d'essai et fiole TEST. Quand la jauge est pleine, le
  mot « Prête ! » laisse sa place à la fiole ; le bouton « Activer la rage » reste.
- `server/previews.js`, `scripts/beta-flags-audit.js`, panel : isolation déclarée, suivi retiré de la liste des ouvertures à faire, textes à jour.

## D. SHA et procédure de test

- `develop` : `d1777c1` · branche `feature/166-potions-test`.
- `node --test test/rage-potions-test-166.test.js` ; navigateur : `test/e2e/rage-potions-test-166.e2e.js` (serveur de test, port 3101).

## E. Vérifications

- **Isolation** : toutes les tables de la base sont comparées avant et après un essai complet (3 potions, 18 blocs dont des coffres), pour un
  inscrit et pour lody avec ses vraies potions. Seule la ligne d'essai change.
- **Tests locaux** : profil CRITIQUE, 287/287 fichiers, **2201/2201 verts** en 14 min 38 s (arbre `89284e708e6c`) ; preuve réutilisée pour `develop` et la
  release (arbre identique).
- **GitHub Actions** : branche `2526979` success (https://github.com/ReC82/Dig/actions/runs/51969255989) ; `develop` `d1777c1` success
  (https://github.com/ReC82/Dig/actions/runs/51972235722) ; `main` `d1777c1` success (https://github.com/ReC82/Dig/actions/runs/51972238195).
- **Navigateur (Chromium 320 / 390 / PC)** : parcours de l'essai entièrement vert, vraie partie identique avant et après (bloc, profondeur, pièces,
  statistiques, jauge, potions). Parcours de la vraie Rage : 48/48, sans régression.
- **Copie de la base de production** : démarrage correct, `quick_check` ok, empreintes identiques sur 16 tables, essai ouvert, potions de lody
  conservées. Copie supprimée.
- **Non vérifié** : téléphone réel.

## F. Déploiement

- `7c523f3` → **`d1777c1`** le 26/12 à 17:02 par `scripts/deploy.sh` ; sauvegarde vérifiée
  `~/backups/dig/dig-20261226-170228-pre-deploy-d1777c1.sqlite`.
- Après : 200 et `1.0.0+d1777c1` sur les deux domaines, journal sans erreur, `quick_check` ok, empreintes identiques à la sauvegarde sur 16 tables,
  décision appliquée une fois, trois potions de lody présentes.
- **Retour arrière** : le plus simple est 🧪 Avant-premières → `rage_potions` → OFF (la fiole disparaît, tout est conservé). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep 7c523f3` puis `sudo systemctl restart dig` ; l'ancienne version rend alors les vraies potions à lody seul.

## G. Test à faire en jeu (3 min)

1. Avec n'importe quel compte inscrit, écran Dig : touche la fiole **TEST** à côté de la jauge de Rage.
2. Touche le bloc une fois : il perd un peu de résistance.
3. Bois une potion, puis maintiens 3 s sur le bloc : il éclate et le suivant arrive. Le quatrième bloc est un coffre.
4. Relâche avant 3 s : rien n'est détruit.
5. Ferme : ton vrai bloc, ta profondeur, tes pièces et ta jauge n'ont pas changé.

## H. Choix faits seul

- **Potions d'essai gratuites et illimitées**, une de chaque à la fois : un quota n'aurait servi à rien, puisqu'il n'y a aucun gain.
- **Mine d'essai à 100 m** (profondeur du premier palier), pioche d'essai à 10 dégâts : il faut une quinzaine de coups ou plus par bloc, ce qui
  montre l'intérêt de la Rage. Constantes en tête de `ragePotionTest.js`.
- **Un coffre tous les 4 blocs**, pour montrer que la Rage les détruit aussi.
- Durées et maintien suivent les réglages du panel 🔥 Rage & potions.

## I. Sections obligatoires

- **Changelog joueur** : `2026-12-26-essai-potions-rage` (nouveauté, 4 langues), publié 10 min après la mise en service.
- **Bientôt** : aucune annonce. L'essai est actif, et l'arrivée des vraies potions n'est pas encore décidée.
- **Point « nouveau »** : aucun, la règle #164 l'exclut pour un TEST.
- **Drapeaux** : `rage_potions` privé (lody) → **TEST gratuit (tous)** ; `rage` inchangé (public). Comptes réservés à lody : 4 → 3 (fonte,
  clés, grottes, suivis par #182 et #184).
- **API IA** : aucun appel ; les icônes de potions existantes sont réutilisées.
- **Recette UX** (captures 320 / 390 / PC relues) : tenus — bloc et boutons visibles sans défiler, règles repliées, boutons de 44 px au moins, aucun
  débordement, animation de la vraie Rage reprise, mouvement réduit respecté (U13/U14). Défaut trouvé et corrigé : à jauge pleine, la rangée
  débordait de 23 px. Limite : à 320 px, « Activer la rage » passe sur deux lignes.

## J. Décisions demandées

Aucune décision utilisateur nécessaire.

## K. Reste à faire

- Ouverture des vraies potions : quand leur obtention ou leur fabrication sera validée (#161 / #169).
- Bilan du classement après une semaine de Rage naturelle.

## Nettoyage fin de ticket du 26/12, fin d'après-midi (#138)

- supprimés par `end-ticket 166 --apply` : dossier de session, base de test, worktree de release `release-d1777c1`, puis worktree du ticket.
- copies de la base de production supprimées, serveurs de test (3101, 3122) arrêtés.
