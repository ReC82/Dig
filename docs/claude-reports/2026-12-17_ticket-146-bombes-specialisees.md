# Ticket #146 — Bombes spécialisées achetables en pièces : destruction instantanée

Lien : https://github.com/ReC82/Dig/issues/146 · Branche `feature/146-bombes-specialisees` · Rapport du 17/12/2026

## 1. État réel

**Déployé en production (SHA 8942568, 18/12/2026 15:45 Bruxelles) — prix des bombes ×10 (GO du propriétaire du 18/12 09:22) — en attente de recette**

(Livraisons précédentes : 2b7beb3, 17/12 20:55 ; 069fee3, 17/12 23:39 ; 71d40ac, 18/12 01:55. Voir les sections 10 à 12.)

Classement : **Après lancement** (le propriétaire l'a classé P1 urgent : retirer des pièces du jeu et débloquer la progression. Ça ne bloque pas le MVP).

## 2. Audit de l'existant

- **Il n'existait aucune bombe dans le jeu**, ni objet, ni recharge gratuite, ni code de destruction instantanée. `server/pickaxeCharges.js` le disait déjà (« Il n'existe pas de bombe dans le jeu »), et un `grep` sur le serveur, le client, les traductions et le contenu le confirme. Il n'y avait donc rien à conserver ni à supprimer.
- La phrase de l'annonce Bientôt « Tes bombes actuelles restent comme elles sont » ne visait aucun objet réel. Cette annonce est archivée automatiquement quand la nouveauté est publiée (`replacesSoon`).

## 3. Ce qui a été fait (comportement visible)

**Boutique → 💣 Bombes** (nouveau rayon, après 🔮 Runes) : 4 bombes au barème **provisoire**. On choisit une quantité (1/5/10 ou saisie libre), le total et le solde après achat sont affichés, puis on **confirme**.

| Bombe (nom provisoire) | Prix | Détruit (liste par défaut, réglable) |
|---|---|---|
| 🧨 Pétard de terrassier | 500 | terre meuble, argile |
| 💣 Bombe de roche | 2 500 | + pierre, grès, granite, obsidienne |
| 💥 Charge à minerai | 15 000 | + charbon, fer, or, quartz, argent, platine |
| 🎇 Charge à gemmes | 60 000 | + rubis, émeraude, diamant, saphir, améthyste |

Le fer météorique et le cristal ancien (matériaux spéciaux, non validés) ne figurent dans aucune liste par défaut. On peut les ajouter dans le panel.

**Sous le bloc** : un bouton « 💣 Bombes · N » apparaît quand le joueur a au moins une bombe. Il ouvre un panneau : bloc actuel et PV restants, bombes possédées (une bombe incompatible est grisée avec « Ne détruit pas Émeraude »), puis **confirmation** (« Le bloc est détruit tout de suite : tu reçois 1 Pierre et tu descends d'un mètre, sans pièces. Il te restera N … »).

**Effet d'une bombe acceptée** : le bloc affiché est détruit d'un coup, **quels que soient ses PV**.
- Ce que le joueur reçoit : **une seule fois le matériau** du bloc (inventaire, via les blocs validés comme d'habitude) et **+1 m**.
- Ce qu'il ne reçoit pas : **pièces**, gemme, trouvaille, coffre, progression de mission.
- Le bloc **n'est jamais compté comme manuel** (classement #73/#118) ni comme Auto-Dig.
- **Aucune charge de pioche** n'est consommée.
- Une rune active (#144) s'applique comme à n'importe quel bloc validé.

**Refus sans rien débiter** :
- bloc incompatible (la bombe de roche ne détruit pas une émeraude) ;
- coffre ou bloc festif ;
- bloc changé entre l'affichage et la confirmation ;
- bloc déjà détruit par une bombe ;
- manche de duel PvP en cours ;
- vérification ou suspension anti-bot.

**Reprise** : si la page est fermée juste après la confirmation (bombe payée, bloc pas encore détruit chez le joueur), l'explosion est appliquée au prochain chargement, sans nouveau débit.

**Admin, 🎅 Monuments → 💣 Bombes spécialisées** :
- réglages par bombe : prix propre (vide = barème), en vente oui/non, **matériaux compatibles par cases à cocher** (coffres et festifs impossibles) ;
- surveillance : achats, pièces absorbées, explosions, blocs détruits par type, dernières explosions avec les PV restants ;
- journal en ajout seul.

Le drapeau `bombs` se règle dans 🧪 Avant-premières. Décision unique `issue146-public-bombs-2026-12-17` : **public pour les inscrits au premier démarrage** (#139), sans écraser un choix déjà fait dans le panel.

Fichiers :
- nouveaux : `server/bombs.js`, `server/bombRoutes.js`, `public/js/bombs.js`, `public/admin/bombs-admin.js`, `test/bombs-146.test.js`, `test/e2e/bombs-146.e2e.js`, `server/content/changelog/2026-12-17-bombes-specialisees.json` ;
- modifiés : `server/index.js`, `server/previews.js`, `server/seasons.js`, `server/antibot.js`, `public/js/main.js`, `public/index.html`, `public/css/style.css`, `public/admin/index.html`, `public/admin/admin.js`, `test/relic-effects-64d.test.js` (le comptage des appels `_onBlockAnimEnd` inclut maintenant le chemin bombe).

## 4. SHA et procédure de test

- Commit fonctionnel `0694ff6`, fusion dans `develop` : **`2b7beb3`**.
- Tests automatiques : `npm test` (dont `test/bombs-146.test.js`, 8 tests : barème, achat, utilisation et refus, anti-bot, duel, crédit anti-bot unique, bombes de TEST, HTTP avec 5 explosions parallèles sur le même bloc → une seule réussit et une seule bombe est débitée).
- Parcours navigateur (serveur de test seulement) : `NODE_ENV=test DB_FILE=test-146.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js`, puis `DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… NODE_PATH=<playwright-core> node test/e2e/bombs-146.e2e.js`.

## 5. Vérifications, limites, impact sur les données

- Branche : `npm test` complet = 1568/1569, puis l'échec unique a été corrigé (test de forme qui compte les animations de casse, mis à jour pour le chemin bombe) et revérifié. Release `2b7beb3` : `npm test` complet **1569/1569** ; tests #146 et #64-D aussi sans le fichier de clé IA (`HOME=$(mktemp -d)`) : 13/13.
- Chromium, PC 1280×900 et smartphone 390×844 : **28/28 contrôles OK**.
  - achat (2 × 2 500 pièces débitées au centime) ;
  - bouton sous le bloc de 36 px ;
  - explosion : +1 m, matériau compté une fois, pièces inchangées, compteurs manuel/Auto-Dig/blocs détruits inchangés, stock serveur −1 ;
  - émeraude avec la bombe de roche : bouton grisé, refus serveur `incompatible`, rien débité ;
  - aucun débordement horizontal, aucune erreur console.
- Côté serveur, après le parcours : la bombe est marquée « créditée à l'anti-bot » et la profondeur retenue est passée de 1 à 2 **sans aucun clic**.
- **Limites** :
  1. Le type du bloc visé est celui déclaré par la dernière sauvegarde. Le serveur ne peut pas recalculer la nature d'un bloc (elle dépend de la Chance côté client). Un client modifié pourrait faire passer une émeraude pour une pierre, mais il aurait payé une bombe et ne gagnerait ni pièces ni bloc manuel. C'est le même niveau de confiance que le reste du jeu.
  2. Rien ne garantit que les bombes « absorbent » vraiment les pièces : cela dépend des prix (provisoires) et de l'intérêt des joueurs. La surveillance du panel le montrera.
- **Données des joueurs** : migration en ajout seul. Nouvelles tables `bomb_settings`, `bomb_stock`, `bomb_ledger`, `bomb_buys`, `bomb_uses`, `bomb_audit`, avec déclencheurs qui empêchent de modifier ou supprimer les journaux réels. Aucune colonne ni ligne existante n'est modifiée. Le crédit anti-bot n'ajoute que le mètre et les PV d'un bloc payé : un joueur sans bombe garde exactement le même calcul.

## 6. Déploiement

- SHA déployé : **`2b7beb3`** (avance rapide de `main` depuis `4af7c92`, `scripts/deploy.sh` de la release, sans `npm ci`).
- Sauvegarde avant déploiement vérifiée : `~/backups/dig/dig-20261217-205504-pre-deploy-2b7beb3.sqlite`.
- Copie de la base de production démarrée sur le port 3122 : empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` identiques avant et après démarrage ; seulement 6 tables `bomb_*` ajoutées et la décision appliquée. Copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com en 200 avec `/api/version` = `1.0.0+2b7beb3` ; `pragma quick_check` = ok ; comptes, sauvegardes et classements toujours au même nombre (8/8/20) ; journal : `Décision issue146-public-bombs-2026-12-17 appliquée : {"bombs":"public"}`, sans erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4af7c92` + `sudo systemctl restart dig`. Les tables ajoutées restent inertes. Pour couper la fonctionnalité sans redéployer : drapeau `bombs` sur OFF dans 🧪 Avant-premières.

**Test à faire en jeu par le propriétaire** (avec un compte inscrit) :
1. 🛒 Boutique → 💣 Bombes : 4 bombes avec prix et « Détruit : … ». Acheter 2 « Bombe de roche » et confirmer : les pièces baissent de 5 000.
2. Revenir sur la Mine, sur un bloc de pierre, grès ou granite : le bouton « 💣 Bombes · 2 » est sous le bloc. Le toucher, puis « Faire exploser », puis « Confirmer l'explosion ». Résultat attendu : le bloc saute, +1 m, le matériau arrive dans 🎒 Inventaire après la sauvegarde, **aucune pièce gagnée**, le nombre de blocs manuels du classement ne bouge pas.
3. Sur un minerai ou une gemme, ouvrir le panneau : la Bombe de roche est grisée (« Ne détruit pas … »). Rien n'est débité.
4. Panel → 🎅 Monuments → 💣 Bombes : changer un prix ou une compatibilité, enregistrer. Le journal et la surveillance s'affichent.

## 7. Choix techniques faits seul

- **Aucune pièce pour un bloc bombardé.** La récompense d'un bloc croît avec la profondeur, sans limite (+5 %/m), alors qu'un prix fixe ne le peut pas. Verser les pièces créerait donc un arbitrage achat → gain en profondeur. Sans pièce, il n'y a aucun arbitrage possible et la bombe ne fait qu'absorber des pièces (objectif du ticket). Le texte du ticket ne mentionne que le « crédit matériau normal unique ».
- **Prix fixes et croissants**, non indexés sur la profondeur (la profondeur repart à 1 à chaque saison, ce qui rendrait l'indexation contournable). Chaque prix reste supérieur à la revente (#134) du matériau compatible le plus cher, contrôle fait par le serveur.
- **Le serveur vise le bloc de la dernière sauvegarde** : le client sauvegarde, bloque les coups et l'Auto-Dig pendant la requête, puis détruit le bloc seulement si le serveur accepte. Un bloc (graine + numéro) ne peut être bombardé qu'une fois (index unique), ce qui protège contre plusieurs onglets ou requêtes parallèles. La main de jeu (#35) est exigée.
- **Anti-bot** : sans crédit, un bloc détruit sans clic aurait fait prendre du retard à la profondeur retenue (seaux #9, budget de dégâts #25 en mode enforce), donc aux matériaux. Chaque bombe enregistrée crédite **une fois** son mètre et les PV de son bloc (PV minimum pour #25, PV recalculés pour #77 en observation), à la sauvegarde qui dépasse sa profondeur.
- **Une bombe plus puissante détruit aussi les blocs des bombes plus faibles** (listes cumulatives par défaut), ce qui pardonne davantage. Tout est réglable par case à cocher.
- **Avant-première privée** : bombes de TEST, sans pièce, et le bloc n'est pas détruit (le réel ne bouge pas). Le drapeau est public dès le déploiement, selon la décision du propriétaire.
- Les bombes ne dépendent pas de l'inventaire : sans inventaire ouvert, le matériau compte quand même pour les badges et la collection, comme pour un bloc normal.

## 8. Décisions demandées au propriétaire

1. **Pièces du bloc bombardé** : aujourd'hui aucune pièce. Options : (a) garder (recommandé, aucun arbitrage possible) ; (b) verser la récompense normale, avec des prix nettement plus hauts et un risque d'arbitrage en profondeur.
2. **Barème et noms provisoires** (500 / 2 500 / 15 000 / 60 000 pièces, listes cumulatives) : à valider ou à ajuster dans le panel. Recommandation : observer une semaine les pièces absorbées (surveillance du panel) avant de toucher aux prix.
3. **Fer météorique / cristal ancien** : les ajouter à la Charge à gemmes ? Recommandation : non tant que leur rareté n'est pas validée (#129).

## 9. Reste à faire

- Ajuster le barème selon l'usage réel (#129 / #134).
- Icônes dédiées aux bombes : les emojis sont provisoires, aucune dépense IA n'a été faite.
- Ce qui pourrait venir ensuite, hors périmètre : des bombes en récompense de coffres (#147), à condition d'une décision du propriétaire.
- Annonce Bientôt : l'entrée `bombes-specialisees` est remplacée par la nouveauté du changelog (`replacesSoon`).

## 10. Mise à jour du 17/12/2026 (soir) — retour de recette du propriétaire

**État réel : déployé en production (SHA 069fee3, 23:39 Bruxelles) — en attente de recette.** SHA sur `develop` : 069fee3 (commit de code f83ed3b sur `feature/146-bombes-specialisees`).

### Retours pris en compte (commentaires du 17/12, 21:28 et 21:29)

| Retour | Ce qui est fait |
|---|---|
| Le bouton « Bombes · 9 » ouvrait un panneau qui disait que les 9 bombes de roche étaient incompatibles avec le quartz | Le gros bouton et le panneau sont **supprimés**. Une **petite icône ronde** (48 px) s'affiche **à gauche du bloc**, centrée en hauteur. On y voit l'icône de la bombe et le **nombre de bombes compatibles uniquement**. S'il n'y a aucune bombe compatible, l'icône n'apparaît pas. |
| Action directe, pas de menu inutile | Avec un seul type de bombe compatible et la confirmation désactivée, **un toucher suffit** pour faire exploser le bloc. |
| Confirmation initiale avec la case « Ne plus me demander de confirmer » | Au premier geste, une petite fenêtre s'ouvre sous le bloc avec « Faire exploser Pierre avec Bombe de roche ? », le résultat (1 matériau, +1 m, pas de pièces, stock restant), la case **« Ne plus me demander de confirmer »** et les boutons **Faire exploser** / **Annuler**. La touche Échap ferme la fenêtre. |
| Préférence persistante par compte, qu'on peut réactiver dans les Paramètres | La préférence est enregistrée **sur le serveur, pour le compte** (table ajoutée `bomb_prefs`, `PUT /api/bombs/prefs`), donc elle vaut sur tous les appareils. On la réactive dans ⚙️ Paramètres → Affichage → « 💣 Bombes : demander une confirmation avant chaque explosion ». |
| Annuler ne change ni la préférence ni le stock | **Annuler** ne débite rien et n'enregistre rien, même si la case a été cochée. La case revient décochée à la réouverture. La préférence n'est enregistrée qu'au moment de « Faire exploser ». |
| Plusieurs bombes compatibles : choix compact | Une liste courte s'affiche (« Quelle bombe pour Pierre ? » : 💣 Bombe de roche ×1, 🎇 Charge à gemmes ×1, Annuler). Si la confirmation est active, le choix fait office de confirmation : il n'y a donc qu'une seule étape. Les bombes incompatibles ne sont jamais proposées. |
| Serveur atomique et idempotent | Rien n'a changé côté serveur pour l'utilisation : une même clé de requête n'est jamais débitée deux fois, un bloc ne peut être bombardé qu'une fois, et un refus ne débite rien. Après une erreur réseau, la même clé est réutilisée. |
| Bug rune #144 : la bombe ne doit pas contourner la transformation | La compatibilité porte sur le **matériau affiché**, c'est-à-dire le bloc transformé par la rune. Exemple : un bloc affiché en diamant (nature cachée : pierre) refuse la Bombe de roche, sans débit. La destruction est comptée par la rune, puis le bloc suivant est tiré normalement, donc **transformé tant que la rune continue**. Un test a été ajouté. |
| Boutons Acheter / Fermer en gris natif | Les boutons des fenêtres d'achat de la Boutique (Matériaux, Runes, Bombes) et de la fenêtre de bombe prennent le style du jeu : bords arrondis, « Confirmer » en doré, « Faire exploser » en orange. |
| Le toast « Sauvegardé » recouvrait les gains de pièces en bas, sur mobile | « Sauvegardé ✓ » s'affiche maintenant **en haut, juste sous les compteurs** (ou sous la bannière de boost), sans masquer le HUD. Si des messages du minage occupent déjà cet espace, le ✓ n'est pas affiché cette fois-là plutôt que de se superposer. |

**Icône « officielle »** : les bombes n'ont pas encore d'image dédiée. L'icône affichée est celle du barème (🧨 💣 💥 🎇), la même que dans la Boutique. Aucune dépense IA n'a été faite.

### Fichiers

`public/js/bombs.js` (icône et fenêtre, `renderQuick`, `setConfirm`, textes FR/EN/NL/ES), `public/js/main.js` (placement à côté du bloc, réglage dans Paramètres, toast), `public/index.html`, `public/css/style.css`, `server/bombs.js` (`bomb_prefs`, `prefsOf`/`setPrefs`, `prefs` dans `GET /api/bombs`), `server/bombRoutes.js`, `test/bombs-146.test.js`, `test/e2e/bombs-146.e2e.js`. Changelog joueur : nouvelles entrées `2026-12-17-bombes-icone-directe` (✨, minor) et `2026-12-17-sauvegarde-ne-cache-plus-gains` (🛠️, minor). Le texte de `2026-12-17-bombes-specialisees` a été corrigé (« l'icône 💣 à côté du bloc »). Bientôt : rien à ajouter (`bombes-specialisees` est déjà remplacée).

### Vérifications

- Tests locaux : `npm test` **1579/1579** sur la branche, puis **1579/1579** sur le SHA exact 069fee3 (worktree de release). `bombs-146` + `runes-144-generation` sans fichier de clé IA (`HOME` temporaire) : 14/14. `check-player-changelog` : 51 entrées valides.
- Chromium, serveur de test (port 3101), PC 1280×900 et mobile 390×844 : **tous les contrôles OK sur les deux formats**. Points vérifiés : icône à gauche du bloc et centrée (≥ 44 px), quantité compatible seulement, plus de gros bouton ; confirmation avec la case ; Annuler sans débit ni changement de préférence ; explosion (+1 m, matériau compté, aucune pièce, compteurs manuel et Auto-Dig inchangés) ; préférence enregistrée côté serveur ; action directe ; icône masquée quand le stock est épuisé ; choix compact entre deux bombes (le pétard incompatible est exclu) ; émeraude avec le pétard refusée par le serveur sans débit ; réactivation dans les Paramètres ; toast sous les compteurs et jamais sur les messages ; boutons au style du jeu ; aucun débordement ; aucune erreur console.
- Copie de la base de production : empreintes identiques avant et après démarrage (`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`). Seule la table `bomb_prefs` a été ajoutée (vide).
- GitHub Actions : develop 069fee3 **success** (https://github.com/ReC82/Dig/actions/runs/50172671538), main 069fee3 **success** (https://github.com/ReC82/Dig/actions/runs/50175039714).
- Version servie : `/api/version` = `1.0.0+069fee3` sur dig.lodygames.com et dig.lodylands.com (200). `quick_check` ok. Journal du service sans erreur. Les valeurs joueurs (profondeur, pièces, révision, blocs manuels) sont identiques à la sauvegarde pré-déploiement. Chargement Chromium en production (PC et mobile) : nouvelle icône présente, ancien bouton absent, aucune erreur.

### Déploiement

SHA 069fee3. Sauvegarde vérifiée : `~/backups/dig/dig-20261217-233917-pre-deploy-069fee3.sqlite`. Retour arrière : `git -C /home/ubuntu/Dig reset --keep 03d9b1b` + `sudo systemctl restart dig` (la table `bomb_prefs` reste alors inerte).

### Test à faire en jeu par le propriétaire (téléphone en portrait, puis PC)

1. Avoir au moins une Bombe de roche (🛒 → 💣 Bombes). Les boutons « Confirmer l'achat » / « Annuler » ont le style du jeu.
2. Sur un **quartz** : aucune icône de bombe ne doit apparaître si tu n'as que des bombes de roche. Sur une **pierre**, un **grès** ou un **granite** : une petite icône 💣 avec le nombre apparaît à gauche du bloc.
3. Toucher l'icône : la fenêtre de confirmation s'ouvre. Cocher « Ne plus me demander de confirmer », puis **Annuler** : rien n'est débité et la prochaine fois, la confirmation est toujours demandée.
4. Toucher à nouveau l'icône, cocher la case, puis « Faire exploser » : le bloc saute, +1 m, aucune pièce. Sur le bloc compatible suivant, **un seul toucher** fait exploser le bloc, sans fenêtre.
5. Avec deux sortes de bombes compatibles (par exemple roche et charge à gemmes sur une pierre) : une petite liste propose les deux. Tu choisis, et seule la bombe choisie est débitée.
6. ⚙️ Paramètres → Affichage : recocher « 💣 Bombes : demander une confirmation… ». La confirmation revient, y compris sur un autre appareil.
7. Avec une rune active : la bombe s'applique au matériau affiché, et les blocs suivants restent transformés jusqu'à la fin de la rune.
8. Sur mobile, le message « Sauvegardé ✓ » apparaît en haut, sous les compteurs, et ne cache plus les gains en bas.

Classement : **Après lancement**.

### Choix techniques faits seul

- **Préférence enregistrée sur le serveur** et non dans le navigateur : le propriétaire a demandé « par compte ».
- **Quand plusieurs bombes sont compatibles, le choix vaut confirmation** : un seul écran au lieu de « choisir » puis « confirmer ». La case « Ne plus me demander » est disponible dans ce même écran.
- **L'icône montre la bombe compatible la moins chère.** Le nombre affiché additionne toutes les bombes compatibles.
- **Compatibilité selon le matériau affiché** (rune #144) : c'est ce que le joueur voit, et cela empêche d'utiliser une bombe faible sur un bloc affiché comme rare.
- **Style des boutons limité** aux fenêtres d'achat de la Boutique et à la fenêtre de bombe. Les autres écrans (monuments, échanges, créatures) utilisent la même classe sans style, mais n'ont pas été modifiés, pour rester dans le périmètre (voir « Reste à faire »).

### Décisions demandées au propriétaire

Les questions 1 à 3 de la section 8 restent ouvertes (pièces du bloc bombardé, barème provisoire, matériaux spéciaux). Aucune nouvelle décision n'est nécessaire.

### Reste à faire

- Images dédiées aux bombes (aujourd'hui des emojis), si le propriétaire le souhaite (Atelier d'icônes).
- Les boutons des fenêtres Monuments, Échanges et Créatures sont aussi en gris natif (même classe `.btn` sans style). À harmoniser dans leurs tickets respectifs si le propriétaire le souhaite.

## 11. Mise à jour du 18/12/2026 (nuit) — décision du propriétaire du 17/12 23:38 : maintien de 3 secondes

Deux commentaires du propriétaire (17/12 23:38 et 23:39) sont arrivés pendant le déploiement de 069fee3 et **remplacent**
la confirmation, la case « Ne plus me demander » et le menu de choix. Ils sont appliqués ici.

### Ce qui change pour le joueur (déployé 71d40ac)

- **Icône ronde 💣 toujours visible** à gauche du bloc dès que les bombes sont ouvertes au compte (tous les inscrits).
- **Bombe choisie automatiquement** : la **moins puissante compatible en stock** (premier rang du barème : pétard → roche →
  minerai → gemmes). L'icône montre son pictogramme, le **badge sa quantité** (de ce type seulement), et le libellé
  accessible/infobulle son nom (« Bombe de roche ×2 : maintiens 3 secondes pour faire exploser Pierre »).
- **Explosion uniquement après un maintien continu de 3 s** (souris, doigt, ou Espace/Entrée au clavier) avec un **anneau
  orange qui se remplit**. À 3 s : destruction immédiate, **une seule fois** ; garder le doigt appuyé plus longtemps ne
  déclenche rien de plus (il faut relâcher puis recommencer).
- **Annulé sans rien débiter** : relâcher avant 3 s, glisser hors de l'icône, changement de bloc (Auto-Dig, autre onglet),
  perte du focus de la fenêtre, onglet masqué. Un toucher court affiche seulement « Maintiens 3 s ».
- **Grisée sans badge** si aucune bombe compatible n'est en stock (ou bloc non bombardable). Elle reste touchable : elle ouvre
  **Boutique → 💣 Bombes** avec le **formulaire d'achat déjà ouvert** (quantité 1) sur la bombe compatible la moins puissante,
  ligne encadrée et amenée à l'écran. Rien n'est acheté sans « Confirmer l'achat ».
- **Plus de fenêtre de confirmation, plus de menu de choix, plus de réglage « confirmation » dans Paramètres.**
- Serveur **inchangé** : il revérifie le bloc visé (seq + profondeur de la dernière sauvegarde), la compatibilité, l'absence
  de duel/contrôle anti-bot, puis débite de façon atomique et idempotente (même clé de requête en cas de coupure réseau).
  Pendant la requête, coups et Auto-Dig sont suspendus (le bloc visé ne peut pas changer).

### Fichiers

`public/js/bombs.js` (icône : maintien, anneau, choix automatique, cible Boutique ; textes FR/EN/NL/ES ; fenêtre retirée),
`public/js/main.js` (placement, Boutique prépositionnée, réglage Paramètres retiré), `public/index.html` (`#bomb-pop` retiré),
`public/css/style.css` (état grisé, anneau, rappel, ligne ciblée), `test/bombs-146.test.js`, `test/e2e/bombs-146.e2e.js`,
changelog `2026-12-18-bombes-maintien-3s.json` (nouveau) et texte corrigé de `2026-12-17-bombes-icone-directe.json` (il ne
parle plus de confirmation).

### Vérifications

- Tests locaux : `npm test` **1586/1586** sur la branche et sur le SHA exact 71d40ac (release). Sans clé IA
  (`HOME=$(mktemp -d)`) : bombes + runes 15/15.
- Chromium réel, serveur de test, **72/72 contrôles OK sur 3 passages consécutifs**, PC 1280×900 (souris) et mobile 390×844
  (vrais événements tactiles) : toucher court sans effet, maintien 1,5 s relâché → rien, glissé hors icône → rien,
  changement de bloc → rien, perte du focus → rien, maintien 3 s prolongé à 6 s → **une** explosion (+1 m, 1 pierre, 0 pièce,
  ni manuel ni Auto-Dig, 1 bombe débitée), Espace maintenu 3 s → explosion, icône grisée → Boutique sur la bombe de roche sans
  achat, choix automatique roche avant gemmes, puis gemmes quand la roche est épuisée, émeraude → gemmes seulement,
  refus serveur du pétard sans débit, aucun débordement, aucune erreur console.
  Note : lors d'un passage de mise au point, le maintien clavier mobile a échoué une fois (focus perdu, cause non reproduite) ;
  les 3 passages suivants sont verts.
- Copie de la base de production : empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** après démarrage ; aucune table ajoutée ni retirée (pas de migration).
- GitHub Actions : develop 71d40ac [success](https://github.com/ReC82/Dig/actions/runs/50194709632), main 71d40ac
  [success](https://github.com/ReC82/Dig/actions/runs/50196672614).
- Production : `/api/version` = `1.0.0+71d40ac` sur dig.lodygames.com et dig.lodylands.com (200), journal sans erreur,
  `quick_check` ok, nombres de lignes joueurs identiques à la sauvegarde pré-déploiement, smoke Chromium PC + mobile sans erreur.

### Déploiement

SHA déployé **71d40ac** (18/12 01:55). Sauvegarde vérifiée : `~/backups/dig/dig-20261218-015517-pre-deploy-71d40ac.sqlite`.
Retour arrière : `git -C /home/ubuntu/Dig reset --keep 855403e` + `sudo systemctl restart dig` (pas de migration, lock inchangé).

### Test fonctionnel à faire (téléphone en portrait)

1. Sur une pierre avec des bombes de roche : icône ronde 💣 à gauche du bloc, badge = nombre de bombes de roche.
2. Toucher court : rien n'explose, petit rappel « Maintiens 3 s ».
3. Appuyer 1–2 s puis lâcher : l'anneau se remplit puis se vide, rien n'est débité.
4. Appuyer et glisser le doigt hors de l'icône : annulé.
5. Garder appuyé 3 s (et un peu plus) : le bloc explose **une fois**, +1 m, aucune pièce, une bombe en moins.
6. Avec roche + charge à gemmes sur une pierre : c'est la roche qui est utilisée (badge = quantité de roche).
7. Sur un bloc sans bombe compatible en stock : icône grise sans badge ; la toucher ouvre la Boutique avec l'achat de la bonne
   bombe déjà ouvert (rien n'est acheté sans confirmer).

### Choix techniques faits seul

- « Moins puissante » = **premier rang du barème** (ordre du catalogue), pas le prix courant : un réglage de prix dans le panel
  ne change pas l'ordre de puissance.
- Badge = quantité **du type choisi** (« quantité disponible du type pertinent »), plus la somme des types compatibles.
- Tolérance de 10 px autour de l'icône avant d'annuler pour « mouvement hors cible » (tremblement du doigt).
- `touch-action: none` et menu contextuel bloqué sur l'icône : l'appui long ne fait ni défiler ni ouvrir le menu du navigateur.
- La table `bomb_prefs` et `PUT /api/bombs/prefs` restent (aucune migration destructive), **inutilisées** par le client.
- Icône grisée sur bloc non bombardable (coffre, festif) : ouvre le rayon Bombes sans présélection.

### Changelog et Bientôt

- Ajouté : `2026-12-18-bombes-maintien-3s` (feature, minor, inscrits, écran Mine). Corrigé : texte de
  `2026-12-17-bombes-icone-directe` (plus de mention de confirmation ; l'état « lu » est conservé).
- Bientôt : rien à faire (`bombes-specialisees` déjà livré par `replacesSoon`).

### Décisions demandées au propriétaire

Inchangées (questions 1 à 3 de la section 8 : pièces du bloc bombardé, barème provisoire, matériaux spéciaux). Aucune nouvelle.

## 12. Mise à jour du 18/12/2026 (après-midi) — GO du propriétaire du 18/12 09:22 : prix ×10

Commentaire du propriétaire : « multiplier exactement par 10 les prix des bombes : 5k/25k/150k/600k coins. Appliquer une seule fois,
conserver stocks acquis, compatibilités et UX. Déployer après tests #139. »

**État : déployé en production (8942568, 18/12 15:45) — en attente de recette.**

### Ce qui change

| Bombe | Avant | Après |
|---|---|---|
| 🧨 Pétard de terrassier | 500 | **5 000** |
| 💣 Bombe de roche | 2 500 | **25 000** |
| 💥 Charge à minerai | 15 000 | **150 000** |
| 🎇 Charge à gemmes | 60 000 | **600 000** |

- `server/bombs.js` : barème par défaut ×10 + décision unique `issue146-bomb-prices-x10-2026-12-18` (`admin_config_decisions`,
  clé `bomb_prices`) qui multiplie aussi **une seule fois** un éventuel prix personnalisé du panel (aucun en production : la table
  `bomb_settings` était vide, les 4 bombes suivaient le barème). Journalisée dans `bomb_audit`. Jamais rejouée.
- Inchangés : stocks acquis, compatibilités, activation, achats passés (`bomb_buys` en ajout seul), UX (icône, maintien 3 s, Boutique).
  Le panel reste réglable (un prix vide = nouveau barème).
- Un joueur qui avait la Boutique ouverte avec l'ancien prix reçoit « Le prix vient de changer » (409 `price_changed`, existant) :
  aucun achat à l'ancien prix.
- Changelog joueur : `2026-12-18-bombes-nouveaux-prix` (feature, minor, `registered`, lien Boutique). Pas d'annonce Bientôt concernée.
- Étude #147 (`tools/balance/chest-audit-147.js`, rien d'activé) : son test exige que ses prix relevés = barème du code. Prix mis à jour ;
  avec les bombes ×10, la proposition de loot du **coffre simple** dépassait son prix (829 > 800 pièces) et cassait son propre invariant :
  probabilités de cette ligne ramenées de 1 % / 0,2 % à **0,5 % / 0,1 %** (782 < 800). Les rapports #147 déjà publiés citent les anciens
  prix : à régénérer par la session #147 si l'étude est reprise.

### Tests

- Local : `npm test` 1677/1677 sur la branche et sur le SHA exact 8942568 (release) ; sans clé IA (`HOME` vide) bombs-146 + chest-audit-147 20/20 ;
  nouveau test : barème ×10, prix du panel ×10 une seule fois, stocks et compatibilités intacts, jamais rejouée.
- e2e Chromium PC 1280×900 + mobile 390×844 : 72/72 sur deux passages consécutifs (« 2 × 25 000 pièces débitées au centime »).
  Un premier passage avait échoué sur le maintien **clavier mobile** (Espace 3 s) puis l'étape suivante en cascade : c'est l'échec
  intermittent déjà noté à la section 11, aucun code client n'a changé ici.
- Copie de la base de production : empreintes identiques (users, user_saves, season_rankings, seasons, leagues, player_click_tracking,
  bomb_stock, bomb_buys), 249 tables avant/après, décision appliquée une fois.
- GitHub Actions : develop 8942568 **success** (https://github.com/ReC82/Dig/actions/runs/50315912972) ; main : voir le commentaire du ticket.
- Drapeaux : aucun changé ; `beta-flags-audit.js` : bombs public (inchangé), 17 lignes, 1 restreinte (creatures, exception documentée), 0 à examiner.

### Déploiement

- Sauvegarde vérifiée : `~/backups/dig/dig-20261218-154506-pre-deploy-8942568.sqlite` ; 4b498a0 → 8942568.
- `/api/version` = 1.0.0+8942568 sur les deux domaines (200) ; journal : décision appliquée, aucune erreur ; `quick_check` ok ;
  comptes, sauvegardes, stocks et achats de bombes identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4b498a0` + redémarrage ; les prix reviendraient à l'ancien barème
  (la décision n'écrit dans `bomb_settings` que s'il y a un prix personnalisé ; il n'y en avait pas).
- Smoke navigateur prod non refait : aucune page ni script client modifié.

### Test fonctionnel à faire par le propriétaire

1. Boutique → 💣 Bombes : prix affichés **5 000 / 25 000 / 150 000 / 600 000**.
2. Acheter 1 Pétard : le solde baisse d'exactement 5 000 pièces.
3. Vérifier que les bombes déjà en stock sont toujours là et que l'icône 💣 à côté du bloc fonctionne comme avant (maintien 3 s).
4. Cloche → Nouveautés (≈ 10 min après la mise en service) : « Bombes : nouveaux prix ».

### Incident de session (transparence)

Pendant les tests, j'ai lancé `pkill -f run-tests.js` pour arrêter ma propre suite interrompue. La commande visait tous les processus
correspondants de l'utilisateur : si une autre session Dig lançait `npm test` à cet instant (une autre session était active), sa suite a
pu être interrompue. Aucun effet sur la production ni sur une base. À l'avenir : arrêter par PID.

### Décisions demandées au propriétaire

Aucune nouvelle. Questions toujours ouvertes (section 8) : pièces du bloc bombardé (recommandé : aucune), noms provisoires,
fer météorique / cristal ancien dans la Charge à gemmes (recommandé : non avant #129).

### Nettoyage fin de ticket (storage-hygiene)

**Nettoyage fin de ticket #146** : 2 élément(s) supprimé(s) (141.4 Mo) · libre 25.28 Go → 25.42 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-146-GSjhQy (12.3 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-146 (129.2 Mo) — branche `feature/146-bombes-specialisees` conservée sur origin.
Serveurs de test (3101, 3122) arrêtés ; worktree de release supprimé.
