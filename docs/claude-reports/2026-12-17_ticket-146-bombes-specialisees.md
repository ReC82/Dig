# Ticket #146 — Bombes spécialisées achetables en pièces : destruction instantanée

Lien : https://github.com/ReC82/Dig/issues/146 · Branche `feature/146-bombes-specialisees` · Rapport du 17/12/2026

## 1. État réel

**Déployé en production (SHA 2b7beb3, 17/12/2026 20:55 Bruxelles) — bombes ouvertes à tous les inscrits — en attente de recette**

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
