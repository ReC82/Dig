# Plan de navigation du panel admin

Source unique : les registres `ADM_NAV_GROUPS`, `ADM_NAV` (rubriques et sous-rubriques) et `ADM_NAV_ACTIONS`
(actions courantes) dans `public/admin/admin.js`. Le menu, la recherche du menu et le plan intégré au panel
(bouton **🧭 Plan & actions courantes**) sont construits depuis ces registres. Ce document en est le reflet :
`test/admin-nav.test.js` échoue si une rubrique, une sous-rubrique ou une action du registre n'y figure pas.

**Règle :** un lien du menu, du plan ou de la recherche ne fait qu'amener au bon endroit (rubrique, section dépliée,
curseur placé). Il ne clique sur rien : aucune publication, aucun enregistrement, aucune réinitialisation. L'action
elle-même reste un bouton avec sa confirmation.

Liens directs (à ajouter après `/admin/`) : `#<rubrique>` (ex. `#players`), `#<rubrique>/<sous-rubrique>`
(ex. `#economy/ledger`), `#a/<action>` (ex. `#a/reset-test`).

## Actions courantes

| Action | Où | Lien direct |
|---|---|---|
| Trouver un joueur (ouvrir sa fiche) | Joueurs & testeurs › Joueurs › recherche du pseudo (en tête de page) | `#a/find-player` |
| Recommencer un test à zéro (joueur) | Joueurs › fiche du joueur › 🧪 Essais de test › « Recommencer un test à zéro » | `#a/reset-test` |
| Exporter l'historique des essais d'un joueur | Joueurs › fiche du joueur › 🧪 Essais de test › Exporter CSV / JSON | `#a/export-tests` |
| Supprimer un compte de test (refaire l'inscription) | Joueurs › fiche du joueur › 🗑 Actions sensibles (repliée) › marquer comme compte de test, puis « Supprimer le compte de test… » | `#a/delete-test-account` |
| Réinitialisation saisonnière partielle (joueur) | Joueurs › fiche du joueur › ⚠ Réinitialisation saisonnière partielle (repliée) | `#a/partial-reset` |
| Tester la protection anti-bot sur un compte | Joueurs & testeurs › Anti-bot › Tester la protection (parcours en 5 étapes) | `#a/sec-test` |
| Voir l'anti-bot d'un joueur | Joueurs & testeurs › Anti-bot › Joueurs à surveiller › Ouvrir la fiche d'un joueur (ou bouton 🛡 de la fiche Joueurs) | `#a/player-antibot` |
| Consulter le journal de sécurité | Joueurs & testeurs › Anti-bot › Diagnostic et historique › Journal des anomalies joueurs | `#a/sec-journal` |
| Préparer une invitation bêta | Joueurs & testeurs › Bêta fermée › « ➕ Inviter un testeur » | `#a/invite` |
| Lire les retours des testeurs | Joueurs & testeurs › Bêta fermée › Retours | `#a/beta-feedback` |
| Révoquer ou archiver un lien, retirer un testeur | Joueurs & testeurs › Bêta fermée › 🗂️ Gérer les invitations et testeurs | `#a/beta-manage` |
| Archiver un retour de test traité | Joueurs & testeurs › Bêta fermée › Retours › 🗄️ Archiver | `#a/beta-archive` |
| Modifier les gains (multiplicateurs) | Jeu & progression › Économie › Gains (prix des coffres en lecture) | `#a/gains` |
| Changer le prix des coffres | Jeu & progression › Coffres & drops (fiche du coffre, brouillon puis publication, #88) | `#a/chest-costs` |
| Vérifier le registre de gemmes | Jeu & progression › Économie › Registre de gemmes | `#a/gem-ledger` |
| Changer la date de fin de la saison | Saisons & compétition › Saison en cours › Date de fin de la saison active | `#a/season-end` |
| Clore la saison (zone critique) | Saisons & compétition › Saison en cours › Zone critique | `#a/season-close` |
| Ajuster les points de récompense d'un joueur | Saisons & compétition › Points de récompense › Ajustement manuel | `#a/points-adjust` |
| Gagnants du concours et remise des lots | Saisons & compétition › Concours › Gagnants et remise des lots | `#a/contest-winners` |
| Traiter les commandes de cadeaux | Saisons & compétition › Boutique de cadeaux › Commandes | `#a/shop-orders` |
| Suspendre une amélioration en urgence | Jeu & progression › Améliorations › 🚨 Suspension d'urgence | `#a/upgrade-suspend` |
| Rédiger une actualité | Contenu & événements › Actualités › « ＋ Ajouter » | `#a/news-add` |
| Préparer un événement | Contenu & événements › Événements › « ＋ Nouvel événement » | `#a/event-add` |
| Tester le passage au mois suivant | Contenu & événements › Événements › Préparation du mois prochain › « 🧪 Tester le passage au mois suivant » | `#a/event-transition` |
| Ajouter un bloc | Jeu & progression › Blocs › « ＋ Ajouter un bloc » | `#a/block-add` |
| Ajouter une mission quotidienne | Jeu & progression › Missions quotidiennes › « ＋ Ajouter une mission » | `#a/mission-add` |
| Voir les dépenses IA (budget) | Exploitation & paramètres › Configuration › 🤖 Budget IA | `#a/ai-budget` |
| Régler le mode anti-bot | Exploitation & paramètres › Configuration › 🛡 Protections (anti-triche) | `#a/antibot-mode` |

## Toutes les rubriques

- **👥 Joueurs & testeurs**
  - 👤 Joueurs (`#players`) — liste paginée (tri, filtre, recherche), fiche : progression, 🧪 essais de test, réinitialisation partielle, 🛡 anti-bot du joueur, 🗑 actions sensibles (compte de test)
  - 🛡 Anti-bot (`#security`)
  - 🧪 Bêta fermée (`#beta`)
- **⛏ Jeu & progression**
  - 🧱 Blocs (`#blocks`)
  - 🎲 Coffres & drops (`#rewards`)
  - ⬆ Améliorations (`#upgrades`)
  - 🔋 Pioche à charges (`#pickaxe`)
  - 🔮 Reliques (`#relics`)
  - 🎯 Missions quotidiennes (`#missions`)
  - ⚔ Duels PvP (`#pvp`) — drapeau OFF par défaut (#126) : duels asynchrones, mode off / pilote / actif (GO + note), barème, durée d'un défi ouvert, diagnostic des duels
  - 👥 Compagnies (duos) (`#companies`) — pilote duos de mineurs (#82, GO du 17/12) : mode off / actif, paramètres provisoires, classement provisoire et éligibilité au concours privé, anomalies, palmarès figés, renommer / retirer un membre, journal
  - 🧪 Avant-premières (`#previews`) — #131 : avant-premières privées par compte (OFF / privé / pilote / public avec GO + note), comptes par ID stable, bac à sable isolé par compte, injection de ressources fictives, reset du seul bac à sable (retaper la clé), journal en ajout seul ; PvP affiché en lecture seule
  - 🎅 Monuments (`#monuments`) — #132 : inventaire permanent et monuments communautaires ; bouton « ＋ Ajouter un monument », dates, recette (matériaux du catalogue), état, visibilité (public = GO), récompense affichée sans bonus, image IA low poly une à la fois (plafond de dépense actif exigé) puis validation, progression TEST et RÉELLE séparées, suppression seulement sans don réel, journal en ajout seul
  - 👑 Pass VIP (`#vip`) — #130 : architecture seulement (aucun paiement, aucun avantage branché) ; droits VIP temporaires cumulables sans renouvellement automatique, attribution manuelle (TEST en privé/pilote via l'avant-première « vip_pass », réelle en public avec GO), révocation, récompense VIP du parrainage OFF (activation = GO + note + avant-première publique, seuil de blocs manuels, 5 filleuls à vie), aperçu rétroactif sans écriture, catalogue d'étude des avantages, journal en ajout seul
  - 💰 Économie (`#economy`)
    - Gains (prix des coffres en lecture) (`#economy/gains`)
    - Registre de gemmes (`#economy/ledger`)
    - Règles économiques (`#economy/rules`)
    - Boutique en gemmes (`#economy/gemshop`)
    - Lot de fragments (€) (`#economy/fragpack`) — offre #85 désactivée : prix, plafonds, journal, activation refusée sans prestataire de paiement
- **🏆 Saisons & compétition**
  - 📊 Saison en cours (`#season-overview`)
  - 🗓 Historique des saisons (`#seasons`, rubrique par défaut)
  - 🏅 Ligues (`#leagues`)
  - 🏆 Classement (`#leaderboard`)
  - ⭐ Points de récompense (`#points`)
  - 🛍 Boutique de cadeaux (`#shop`)
  - 🎁 Concours (`#contest`)
- **📰 Contenu & événements**
  - 📰 Actualités (`#news`)
  - 🎉 Événements (`#events`)
  - ✨ Micro-bonus (brouillons) (`#microbonus`) — #81 : bonus de dégâts fractionnaires préparés en brouillon, jamais actifs en jeu
  - 📿 Collections (`#collections`)
  - 🎖 Badges (`#badges`)
- **🎨 Visuels**
  - 🎨 Atelier d'icônes (`#icons`)
- **🛠 Exploitation & paramètres**
  - 📢 Publicité (`#ads`)
  - ⚙ Configuration (`#config`)

## Ajouter une rubrique ou une action

1. Rubrique : une `<section id="tab-<id>" class="tab-content hidden">` dans `public/admin/index.html` + une ligne dans
   `ADM_NAV`. Sous-rubriques : `subs: [{ id, label, keywords }]` et l'attribut `data-sub="<id>"` sur les blocs de la
   section.
2. Action : une ligne dans `ADM_NAV_ACTIONS` (`tab`, `sub` facultatif, `target` = identifiant d'un élément existant,
   `player: true` si l'endroit est dans la fiche d'un joueur, `help` = aide courte).
3. Mettre ce document à jour (le test le vérifie).

## Règle de conception commune (#76-D, demande du propriétaire du 10/11/2026)

Règle générale du panel (l'assistant de publication d'une série reste piloté par #39) :

1. **Une tâche principale par écran.** Chaque rubrique a, sous son titre, « ⓘ À quoi sert cet écran ? » (replié par
   défaut) : ce que l'écran permet, la tâche principale, les mots utiles. Source unique : `ADM_TAB_HELP` dans
   `public/admin/admin-ux.js` — **toute nouvelle rubrique du registre `ADM_NAV` doit y avoir son entrée** (vérifié par
   `test/admin-ux-76d.test.js`).
2. **Aucun message d'erreur sans solution.** Toute erreur affichée dans un élément `.error` reçoit automatiquement :
   « ✎ Corriger : <champ> » quand le message cite un champ de la fiche (ou « champs requis » → premier champ vide),
   « ↻ Réessayer » pour un échec de chargement d'une rubrique, « ❓ Que veut dire … ? » quand il emploie un mot
   technique. Pour en profiter, un message doit **citer le libellé exact du champ**. `data-adm-nofix` exclut un
   élément. « Corriger » ne fait que placer le curseur ; il n'enregistre ni ne publie rien.
3. **Mots techniques expliqués en français simple** : 📖 Lexique (menu, sous « Plan & actions courantes »), source
   `ADM_GLOSSARY`. Ajouter un mot = une entrée (terme, explication, exemple chiffré si utile, formes reconnues).
4. **Détails techniques repliés** (`<details>` « Comprendre les détails » / « Diagnostic ») et **publication toujours
   distincte de l'enregistrement du brouillon**, avec une confirmation qui résume l'effet pour les joueurs.
5. Ne change ni les calculs, ni les routes, ni les permissions ; aucune image générée.
