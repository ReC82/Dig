# Ticket #114 — [P1][UX Collection] Résumé de bonus ultra-compact et archives mensuelles en tuiles ouvrables

Lien : https://github.com/ReC82/Dig/issues/114 — inclut le complément du propriétaire du 06/12 (onglets Semaine | Événements | Reliques).

## 1. État réel

**Déployé en production (SHA c9a3f5e) — en attente de recette.** `/api/version` = `1.0.0+c9a3f5e` sur dig.lodygames.com et dig.lodylands.com.

## 2. Résultat — ce qui change pour le joueur

**Collection en trois onglets** (sous le HUD, collés en haut pendant le défilement) : `📅 Semaine` | `🎉 Événements` | `✨ Reliques`.
- Ouverture normale de Collection = **Semaine**, même après revisite. Retour depuis Profil/Paramètres = onglet d'origine conservé.
- Un onglet n'affiche **que sa vue** ; les deux autres sont **vidées** (aucune grille cachée dans le DOM). Pas de rechargement, minage et sauvegarde inchangés.
- Accessibilité : `role="tablist"/"tab"/"tabpanel"`, `aria-selected`, focus itinérant, ← → Début Fin, cibles ≥ 44 px ; à 320 px un libellé long passe sur 2 lignes au lieu d'être tronqué.
- La fiche Pioche (#108) « Voir les reliques » ouvre **directement l'onglet Reliques**.
- Icône des reliques : celle déjà enregistrée dans l'atelier (`reliques`, ✨ ou image appliquée), pour ne pas confondre avec 💎 gemmes.

**Semaine** : design compact #39 inchangé (titre, case secrète x/7, 7 cartes, trophée #100), archives hebdomadaires repliées, lien « Voir mes badges dans le Profil ».

**Événements** :
1. Mois en cours : **un seul en-tête** « 🎄 Noël sous la mine · 11/31 » + `?`, pastilles de rareté, et un petit « Jusqu'au 31/12 » **exact** (fin à minuit du 1er janvier, heure de Bruxelles → dernier jour 31/12 ; plus jamais « 1er janvier »). Toucher cette date ouvre la fiche de l'événement (accroche, date complète, objets gardés à vie). Grille des 31 cartes avec ×1/×2/×3. Retirés de la vue : le paragraphe sur les doubles (toujours dans le `?` « Souvenirs du mois »), l'accroche narrative, « les objets restent… », la règle des bonus.
2. **Bonus de tes souvenirs** : 3 lignes au plus, une par effet, calculées par le vrai moteur (MicroBonus, calendrier de Bruxelles), sommes exactes en centièmes, ciblage inclus — ex. « ⚔️ +0,06 dégât par coup · Terre +0,02 », « 💰 +2,8 % de pièces · Terre +0,6 % · Pierre +0,3 % », « 🔋 9 % de coups sans charge » — seulement les bonus **actifs aujourd'hui**, puis « +4 sous conditions » et **Voir tous mes bonus** : totaux par effet (dont part « certains jours »), charges économisées, listes repliées « Actifs aujourd'hui » / « Sous conditions » ; chaque ligne ouvre la fiche du souvenir (même archivé).
3. **Mois précédents** : une tuile par mois « 🏛️ Novembre déterre l'Histoire · 9/30 » (types distincts trouvés / **vrai total publié**, fourni par le serveur), du plus récent au plus ancien ; avec plusieurs années, l'année la plus récente ouverte, les précédentes repliées (« 2025 · 12 mois »). Toucher une tuile remplace la liste par la grille du mois (×N, fiches d'origine) avec « ‹ Mois précédents » ; le retour Android / navigateur et Échap referment le mois, la tuile reprend le focus et le défilement d'avant est restauré. Une seule grille passée dans le DOM à la fois.

**Reliques** : vue de premier niveau — compteur « x/y débloquées — 🔮 n fragments » + `?`, grille existante (prix, boutons Débloquer/Améliorer inchangés), et **fiche** au toucher du nom ou de l'icône (description, effet actuel, niveau suivant).

### Mesures avant / après (base de test reproduisant la recette : Noël 11/31 dont ×3/×2, Novembre 9/30, 20 souvenirs à bonus)

| Mesure (onglet Événements) | 320 px | 390 px | 1280 px |
|---|---|---|---|
| Hauteur avant la 1re carte du mois actif | 732 → **153** | 612 → **153** | 584 → **129** |
| Hauteur du résumé des bonus (fermé) | 544 → **196** | 464 → **166** | 450 → **152** |
| Hauteur totale de la page | 3642 → **1636** | 3149 → **1315** | 3045 → **1277** |
| Nœuds DOM de la vue Collection | 440 → **220** | 440 → **220** | 440 → **220** |
| Cartes dans le DOM | 47 → **31** | 47 → **31** | 47 → **31** |

« Voir tous mes bonus » ouvert : 370 à 463 px selon la langue. Aucun débordement horizontal, aucune erreur JS, sur 320/360/390/430/1280 px × FR/EN/NL/ES/IT. 14 mois d'archives sur 2 années vérifiés visuellement.

## 3. Fichiers

- `public/index.html` — onglets + 3 panneaux.
- `public/js/main.js` — `_setCollectionTab`, `_initCollectionTabs`, `switchView(viewId, opts)`, `renderEvents` réécrit (`_drawEvents`, `_eventCardHtml`, `_monthArchivesHtml`, `_openEventMonth`/`_closeEventMonth`, `_showEventSheet`), `_souvenirBonusSummary` compact, `showRelicSheet`, cache 30 s de `/api/events`.
- `public/js/microBonus.js` — `targetLabel()` (nom de cible, lecture seule).
- `server/monthlyEvents.js` — mois passés : `startsAt` et `total` (types publiés) en plus ; seuls les objets possédés sont toujours envoyés.
- `public/css/style.css`, `public/js/i18n.js`, `i18n/it.json` + `public/js/locales/it.js` (pilote italien, 100 %).
- `server/content/changelog/2026-12-06-collection-trois-onglets.json` (#102).
- Tests : nouveau `test/collection-tabs-events-114.test.js` ; tests existants mis à jour là où la décision du 06/12 retire volontairement un élément (paragraphe des doubles, « Souvenirs du mois » comme titre permanent, ? Badges de Collection, signature de `switchView`).

## 4. SHA, branche, procédure de test

- Branche `feature/114-collection-onglets-compacte` (commit 76c6ebd), **develop c9a3f5e**.
- `npm test` : 1360/1360 (local), 1360/1360 avec `HOME=$(mktemp -d)` (sans clé IA). Release : voir Déploiement.
- Navigateur headless (Chromium, base de test, port 3101) : script de parcours (onglet par défaut, Événements, bonus ouvert/fermé, ouverture d'un mois → `history.back()` → tuiles + défilement restauré, Reliques + fiche, clavier, Profil→retour, nav Collection → Semaine).

## 5. Vérifications, limites, données joueurs

- **Aucun gain, bonus, probabilité, drop, stock, prix ni échange modifié** ; les moteurs #81/#93/#100/#113 ne sont pas touchés (affichage seulement). Pas de migration, pas d'écriture en base.
- Limite : `/api/events` envoie toujours les objets possédés de tous les mois passés (données légères) ; seules les grilles ne sont plus rendues. Paginer côté serveur n'est utile qu'après plusieurs années.
- Limite : la grille d'un mois passé ne montre que les souvenirs possédés (comme avant) ; les « ? » d'un mois terminé ne sont pas affichés.
- Non mesuré : performance sur un vrai téléphone Android (seulement émulation mobile headless) ; thème clair (le jeu n'en a pas).

## 6. Déploiement

- **Tests locaux** : 1360/1360 (worktree), 1360/1360 sans clé IA (`HOME=$(mktemp -d)`), 1360/1360 dans la release c9a3f5e.
- **GitHub Actions** : branche 76c6ebd ✅ https://github.com/ReC82/Dig/actions/runs/47698028415 · develop c9a3f5e ✅ https://github.com/ReC82/Dig/actions/runs/47698041205 · main c9a3f5e ✅ https://github.com/ReC82/Dig/actions/runs/47699278924
- **Version servie** : `1.0.0+c9a3f5e` (les deux domaines, HTTP 200).
- Copie de la base de production démarrée en release (port 3122) : santé + version OK, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après ; copie supprimée.
- `scripts/deploy.sh` (de la release) : 045a62a → c9a3f5e, sauvegarde vérifiée `~/backups/dig/dig-20261206-214215-pre-deploy-c9a3f5e.sqlite`, santé et version OK. Après : `journalctl` sans erreur, `quick_check` = ok, empreintes identiques à la sauvegarde pré-déploiement.
- Contrôle navigateur en production (invité, 390 et 1280 px) : Semaine par défaut, « 🎄 Noël sous la mine · 0/31 », 6 reliques, grille Événements vidée hors de son onglet, aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 045a62a` + `sudo systemctl restart dig` (aucune migration, aucune donnée touchée).
- Changelog joueur : `server/content/changelog/2026-12-06-collection-trois-onglets.json` (publié automatiquement après 10 min de service).

### Test fonctionnel à faire par le propriétaire (téléphone, ~2 min)

1. Ouvrir **Collection** → l'onglet **📅 Semaine** est sélectionné, la collection de la semaine s'affiche seule.
2. Toucher **🎉 Événements** → en tête « 🎄 Noël sous la mine · 11/31 » (ton vrai chiffre), un seul compteur, « Jusqu'au 31/12 » ; la grille des 31 cases ×1/×2/×3 suit immédiatement.
3. Sous la grille : **✨ Bonus de tes souvenirs** en 3 lignes au plus + « +N sous conditions » → toucher **Voir tous mes bonus** : totaux, puis listes repliées ; toucher une ligne ouvre la fiche du souvenir.
4. **Mois précédents** : tuile « 🏛️ Novembre déterre l'Histoire · 9/30 » → la toucher ouvre les 9 souvenirs ; bouton retour Android → retour à la tuile, à la même hauteur.
5. Toucher **✨ Reliques** → la grille des reliques seule ; toucher un nom de relique → sa fiche.
6. Barre du haut → fiche **Pioche** → « Voir les reliques » → Collection s'ouvre directement sur Reliques.

Résultat attendu : rien d'autre ne s'affiche sous la vue choisie ; aucun montant de bonus, de pièces ou de reliques ne change.

## 7. Choix techniques faits seul

- Onglet Reliques avec l'icône d'atelier `reliques` (✨) plutôt que 💎, qui désigne déjà les gemmes.
- « Actifs aujourd'hui » (et non « maintenant ») : les calendriers des bonus sont par jour civil de Bruxelles ; un bonus ciblé (Pierre…) est affiché avec sa cible sur la même ligne.
- Le lien « Voir mes badges » reste dans Semaine (une ligne), sans titre « Badges et succès » (les badges vivent dans le Profil, #115).
- Cache client de 30 s de `/api/events` : alterner les onglets ne consomme pas la limite de 30 lectures/min partagée avec les actualités ; relecture forcée après une découverte.
- Années antérieures repliées automatiquement (au-delà de l'année la plus récente).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Reste à faire

- Recette en jeu par le propriétaire (téléphone + PC).
- Après lancement (suggestion, non implémentée) : liens directs « Voir dans Collection » depuis la fenêtre de découverte d'un souvenir vers l'onglet Événements (l'API `switchView('collection', { collectionTab: 'events', eventId })` est prête) ; pagination serveur des mois passés au-delà de 3 ans.

Classement : **Après lancement** (UX P1, non bloquant MVP).
