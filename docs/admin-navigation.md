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

Pastille ⭐ = affichée dans l'**Accès rapide** du menu.

| Action | Où | Lien direct |
|---|---|---|
| ⭐ Trouver un joueur (ouvrir sa fiche) | Joueurs › Joueurs › recherche du pseudo (en tête de page) | `#a/find-player` |
| Recommencer un test à zéro (joueur) | Joueurs › fiche du joueur › 🧪 Essais de test › « Recommencer un test à zéro » | `#a/reset-test` |
| Exporter l'historique des essais d'un joueur | Joueurs › fiche du joueur › 🧪 Essais de test › Exporter CSV / JSON | `#a/export-tests` |
| Supprimer un compte de test (refaire l'inscription) | Joueurs › fiche du joueur › 🗑 Actions sensibles (repliée) › marquer comme compte de test, puis « Supprimer le compte de test… » | `#a/delete-test-account` |
| Réinitialisation saisonnière partielle (joueur) | Joueurs › fiche du joueur › ⚠ Réinitialisation saisonnière partielle (repliée) | `#a/partial-reset` |
| Tester la protection anti-bot sur un compte | Joueurs › Anti-bot › Tester la protection (parcours en 5 étapes) | `#a/sec-test` |
| Voir l'anti-bot d'un joueur | Joueurs › Anti-bot › Joueurs à surveiller › Ouvrir la fiche d'un joueur (ou bouton 🛡 de la fiche Joueurs) | `#a/player-antibot` |
| Consulter le journal de sécurité | Joueurs › Anti-bot › Diagnostic et historique › Journal des anomalies joueurs | `#a/sec-journal` |
| Préparer une invitation bêta | Joueurs › Bêta fermée › « ➕ Inviter un testeur » | `#a/invite` |
| Lire les retours des testeurs | Joueurs › Bêta fermée › Retours | `#a/beta-feedback` |
| Révoquer ou archiver un lien, retirer un testeur | Joueurs › Bêta fermée › 🗂️ Gérer les invitations et testeurs | `#a/beta-manage` |
| Archiver un retour de test traité | Joueurs › Bêta fermée › Retours › 🗄️ Archiver | `#a/beta-archive` |
| Modifier les gains (multiplicateurs) | Économie & boutique › Économie › Gains (prix des coffres en lecture) | `#a/gains` |
| Changer le prix des coffres | Économie & boutique › Coffres & drops (fiche du coffre, brouillon puis publication, #88) | `#a/chest-costs` |
| Vérifier le registre de gemmes | Économie & boutique › Économie › Registre de gemmes | `#a/gem-ledger` |
| ⭐ Changer la date de fin de la saison | Compétition › Saison en cours › Date de fin de la saison active | `#a/season-end` |
| Clore la saison (zone critique) | Compétition › Saison en cours › Zone critique | `#a/season-close` |
| Ajuster les points de récompense d'un joueur | Compétition › Points de récompense › Ajustement manuel | `#a/points-adjust` |
| Gagnants du concours et remise des lots | Compétition › Concours › Gagnants et remise des lots | `#a/contest-winners` |
| Traiter les commandes de cadeaux | Compétition › Boutique de cadeaux › Commandes | `#a/shop-orders` |
| Suspendre une amélioration en urgence | Jeu & minage › Améliorations › 🚨 Suspension d'urgence | `#a/upgrade-suspend` |
| ⭐ Rédiger une actualité | Contenu & visuels › Actualités › « ＋ Ajouter » | `#a/news-add` |
| Préparer un événement | Contenu & visuels › Événements › « ＋ Nouvel événement » | `#a/event-add` |
| Tester le passage au mois suivant | Contenu & visuels › Événements › Préparation du mois prochain › « 🧪 Tester le passage au mois suivant » | `#a/event-transition` |
| Ajouter un bloc | Jeu & minage › Blocs › « ＋ Ajouter un bloc » | `#a/block-add` |
| Ajouter une mission quotidienne | Jeu & minage › Missions quotidiennes › « ＋ Ajouter une mission » | `#a/mission-add` |
| ⭐ Recette de l'incubation (œuf expérimental) | Village & Diglings › Diglings (créatures) › 🧪 Tests admin — 🥚 Diglings → 🧪 Tests admin → Recette de l'incubation : état de l'œuf, attribution (GO), remise à zéro (RESET), réglages de recette. | `#a/incubation-recipe` |
| Recette de l'exploration des créatures | Village & Diglings › Diglings (créatures) › 🧪 Tests admin — 🥚 Diglings → 🧪 Tests admin → Exploration : ouverture (GO + note après l'éclosion), durée, zones (JSON avancé replié), remise à zéro. | `#a/explore-recipe` |
| Régler le premier œuf (chance, garantie) | Village & Diglings › Diglings (créatures) › 🌱 Premier œuf & types — 🥚 Diglings → 🌱 Premier œuf & types : activation, chance de base, pas, garantie ; types d'espèces ; compatibilité des incubateurs ; visibilité au bestiaire. | `#a/starter-egg` |
| Œufs de progression par profondeur (paliers) | Village & Diglings › Diglings (créatures) › 🌱 Premier œuf & types — 🥚 Diglings → 🌱 Premier œuf & types : interrupteur des œufs garantis à 50, 100, 150, 200, 300, 400, 600, 750 et 1 000 m ; œufs remis et éclos par palier. | `#a/progress-eggs` |
| Œufs cachés (chances, garanties) | Village & Diglings › Diglings (créatures) › 🌱 Premier œuf & types — 🥚 Diglings → 🌱 Premier œuf & types : interrupteur, chance par bloc et garantie par rareté, œufs trouvés par espèce. | `#a/hidden-eggs` |
| Couverture du bestiaire (type × rareté) | Village & Diglings › Diglings (créatures) › 🌱 Premier œuf & types — 🥚 Diglings → 🌱 Premier œuf & types : les 45 combinaisons, espèces, régime, source et disponibilité. | `#a/bestiary-coverage` |
| Résonances des Diglings (chances, aperçu) | Village & Diglings › Diglings (créatures) › 🌱 Premier œuf & types — 🥚 Diglings → 🌱 Premier œuf & types : tirage actif, chances (somme 100 %), répartition réelle, aperçu des 4 effets sans donner d'œuf. | `#a/resonances` |
| Régler l'œuf de parrainage | Village & Diglings › Diglings (créatures) › Incubateur & parrainage — 🥚 Diglings → Incubateur & parrainage : conditions (filleuls, profondeur, blocs, ancienneté), activation, réexamen. | `#a/referral-egg` |
| Ajouter un monument | Village & Diglings › Monuments — « ＋ Ajouter un monument » ouvre la fiche dédiée ; « ✎ Modifier » sur un monument aussi. | `#a/monument-add` |
| Régler la revente et le stock des matériaux | Économie & boutique › Matériaux, runes & bombes › 🧱 Matériaux — 🛒 Matériaux, runes & bombes → 🧱 Matériaux : barème, plafond quotidien, prix par matériau. | `#a/material-prices` |
| Ajouter un bâtiment au village | Village & Diglings › Mon village › Bâtiments — 🏡 Mon village → Bâtiments → « ＋ Ajouter un bâtiment » (une ligne = un type). | `#a/village-building-add` |
| Voir les dépenses IA (budget) | Configuration & tests › Configuration › 🤖 Budget IA | `#a/ai-budget` |
| Régler le mode anti-bot | Configuration & tests › Configuration › 🛡 Protections (anti-triche) | `#a/antibot-mode` |

## Toutes les rubriques

Regroupement par **domaines** (#162, recette du 24/12) : une seule catégorie ouverte à la fois dans le menu (celle de la rubrique affichée), pastilles **Accès rapide** sous « Plan & actions courantes », sous-rubriques en pastilles en tête de page (mobile et PC).

- **👥 Joueurs**
  - 👤 Joueurs (`#players`) — liste paginée (tri, filtre, recherche), fiche : progression, 🧪 essais de test, réinitialisation partielle, 🛡 anti-bot du joueur, 🗑 actions sensibles (compte de test)
  - 🛡 Anti-bot (`#security`)
  - 🧪 Bêta fermée (`#beta`)
- **⛏ Jeu & minage**
  - 🧱 Blocs (`#blocks`)
  - ⬆ Améliorations (`#upgrades`)
  - 🔋 Pioche à charges (`#pickaxe`)
  - 🔮 Reliques (`#relics`)
  - ⭐ Niveau du joueur (`#player-xp`) — #160 : courbe d'XP, XP par source, compétences (effet par rang, rangs, pause, début de l'endurance), remboursement d'une compétence, contrôle XP/points, journal
  - 🧩 Épreuves (`#challenges`) — Parties du jour (#260) : règle d'entrée par épreuve (gratuites, prix, multiplicateur, maximum), journal, remise à zéro de recette ; Résonance des filons (#159) : récompenses par niveau et du filon du jour, suivi, solutions ; Les Galeries oubliées (#251) : mêmes réglages, chemins solutions ; Épreuve des profondeurs (#245) : difficulté, paliers du jour, sceaux, dernières épreuves ; Tour des mineurs (#246) : objectifs, durées, récompenses, cadence réelle par étage et par type d'écran ; Salles enfouies (#249) : cadence des portes, garantie, plafond du jour, coups, types ouverts, dernières portes
  - 🎯 Missions quotidiennes (`#missions`) — missions du jour (#68) et 📅 missions de la semaine (#217), même brouillon et même publication
- **🏡 Village & Diglings**
  - 🏡 Mon village (`#village`) — #136 (rubrique propre depuis #162) : terrain, extensions, chantiers et comptes pilotes ; catalogue des bâtiments avec l'état « en jeu » effectif (ex. incubateur piloté par 🥚 Diglings) ; niveaux et branches de la forge, fonte des lingots (#181), clés de coffre (#182), maroquinerie (#213), niveaux des Diglings et camp d'entraînement (#214), pierres d'affinité (#183) ; recettes et stocks de l'atelier d'alchimie (#169) ; journaux repliés
    - Terrain & réglages (`#village/settings`)
    - Bâtiments (`#village/catalog`)
    - Niveaux & forge (`#village/levels`)
    - 🌱 Cultures (`#village/crops`)
    - ⚗️ Alchimie (`#village/alchemy`)
    - Journaux (`#village/logs`)
  - 🥚 Diglings (créatures) (`#creatures`) — #135/#153/#157/#158 (rubrique propre depuis #162) : 🧪 Tests admin en premier (🟨 recette réelle de l'incubation et de l'exploration du compte du propriétaire, 🟦 bac à sable synthétique, clairement séparés), incubation, drop réel et éditions (GO + note), espèces (JSON contrôlé) et visuels, incubateur constructible + œuf de parrainage, journaux
    - 🧪 Tests admin (`#creatures/tests`)
    - 🧭 Aventures (`#creatures/adventures`)
    - 🌡️ Climats et Pharmacie (`#creatures/climate`)
    - 🕳️ Grottes (`#creatures/caves`)
    - Incubation (`#creatures/incubation`)
    - Drop & éditions (`#creatures/drop`)
    - 🌱 Premier œuf & types (`#creatures/starter`)
    - Espèces & visuels (`#creatures/species`)
    - Incubateur & parrainage (`#creatures/referral`)
    - Journaux (`#creatures/logs`)
  - 🎅 Monuments (`#monuments`) — #132 : monuments communautaires seuls (#162) ; « ＋ Ajouter » / « ✎ Modifier » ouvrent la fiche dédiée (dates, recette, stades illustrés, état, visibilité public = GO, récompense affichée sans bonus) ; image IA unique facultative (une par clic, sans plafond obligatoire depuis #154 du 24/12 ; plafond ⚙ Config → Budget IA appliqué seulement s'il est activé) puis validation ; progression TEST et RÉELLE séparées ; suppression seulement sans don réel ; journal replié ; #210 : 🧮 simulateur de taille (calcul seul), chantier à participations (parts, budget, recettes par rang), « 🚧 Valider et ouvrir le chantier » (GO, règles figées), interrupteur des bonus de récolte
  - 🤝 Amis et coups de main (`#friends`) — état, limites, gain, types de chantiers aidables (#247), 50 dernières aides, signal « même adresse », journal ; ouverture dans 🧪 Accès aux fonctions
  - 🏮 Confréries (`#brotherhoods`) — état, barème borné du chantier hebdomadaire (#248), simulation d'une semaine, groupes (renommer, dissoudre), lots remis, signal « même adresse », journal ; ouverture dans 🧪 Accès aux fonctions
- **💰 Économie & boutique**
  - 💰 Économie (`#economy`)
    - Gains (prix des coffres en lecture) (`#economy/gains`)
    - Registre de gemmes (`#economy/ledger`)
    - Règles économiques (`#economy/rules`)
    - Boutique en gemmes (`#economy/gemshop`)
    - Lot de fragments (€) (`#economy/fragpack`) — offre #85 désactivée : prix, plafonds, journal, activation refusée sans prestataire de paiement
  - 🎲 Coffres & drops (`#rewards`)
  - 🛒 Matériaux, runes & bombes (`#consumables`) — barèmes des articles de la Boutique payés en pièces (#162 : sortis de Monuments) : 🧱 revente des matériaux et stock commun (#134), 🔮 runes (#144), 💣 bombes (#146) ; chaque barème a son bouton Enregistrer et son journal replié
    - 🧱 Matériaux (`#consumables/materials`)
    - 🔮 Runes (`#consumables/runes`)
    - 💣 Bombes (`#consumables/bombs`)
    - 🔥 Rage & potions (`#consumables/rage`)
  - 👑 Pass VIP (`#vip`) — #130 : architecture seulement (aucun paiement, aucun avantage branché) ; droits VIP temporaires cumulables sans renouvellement automatique, attribution manuelle (TEST en privé/pilote via l'avant-première « vip_pass », réelle en public avec GO), révocation, récompense VIP du parrainage OFF (activation = GO + note + avant-première publique, seuil de blocs manuels, 5 filleuls à vie), aperçu rétroactif sans écriture, catalogue d'étude des avantages, journal en ajout seul
- **🏆 Compétition**
  - 📊 Saison en cours (`#season-overview`)
  - 🗓 Historique des saisons (`#seasons`, rubrique par défaut)
  - 🏅 Ligues (`#leagues`)
  - 🏆 Classement (`#leaderboard`) — carte « 🥇 Palmarès par activité » (#250) : mesures affichées, départ et source des données, contrôle du calcul, journal
  - ⭐ Points de récompense (`#points`)
  - 🛍 Boutique de cadeaux (`#shop`)
  - 🎁 Concours (`#contest`)
  - ⚔ Duels PvP (`#pvp`) — drapeau OFF par défaut (#126) : duels asynchrones, mode off / pilote / actif (GO + note), barème (un défi en attente reste ouvert jusqu'à la fin de la saison, #201), diagnostic des duels
  - 👥 Compagnies (duos) (`#companies`) — pilote duos de mineurs (#82, GO du 17/12) : mode off / actif, paramètres provisoires, classement provisoire et éligibilité au concours privé, anomalies, palmarès figés, renommer / retirer un membre, journal
- **📰 Contenu & visuels**
  - 📰 Actualités (`#news`) — carte repliée « 📱 Notifications du téléphone » (#209) : interrupteur global et par catégorie, horaire du résumé, volumes agrégés
  - 🎉 Événements (`#events`)
  - ✨ Micro-bonus (brouillons) (`#microbonus`) — #81 : bonus de dégâts fractionnaires préparés en brouillon, jamais actifs en jeu
  - 📿 Collections (`#collections`)
  - 🎖 Badges (`#badges`)
  - 🎨 Atelier d'icônes (`#icons`)
- **⚙ Configuration & tests**
  - ⚙ Configuration (`#config`)
  - 🧪 Avant-premières (`#previews`) — #131 : avant-premières privées par compte (OFF / privé / pilote / TEST GRATUIT ouvert à tous, seulement si la fonctionnalité déclare son isolation (#139) / BÊTA RÉELLE avec GO + note), comptes par ID stable, bac à sable isolé par compte, injection de ressources fictives, reset du seul bac à sable (retaper la clé), journal en ajout seul ; PvP affiché en lecture seule
  - 📢 Publicité (`#ads`)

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
