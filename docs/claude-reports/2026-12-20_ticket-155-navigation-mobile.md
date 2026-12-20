# Ticket #155 — Refonte navigation globale et écran Amélios — mobile first

Lien : https://github.com/ReC82/Dig/issues/155 · branche `feature/155-navigation-mobile`

## 1. État réel (20/12/2026)

**Déployé en production (SHA `0a62368`) — en attente de recette du propriétaire.**
Commit du ticket `985757e` (branche `feature/155-navigation-mobile`), intégré dans `develop` par `0a62368`.

## 2. Plan de navigation (proposition du propriétaire vérifiée sur parcours réels)

| Zone | Avant | Après (#155) |
|---|---|---|
| Barre du bas (6 entrées) | Dig · Amélios · Collection · Quotidien · Saison · Village | **inchangée** (ordre, libellés, icônes) ; pastille rouge sur Saison si une invitation de compagnie attend |
| En-tête | Aide · Actualités · Boutique · Profil · Paramètres | inchangé |
| **Amélios** | améliorations + coffres de saison + guide « Où dépenser quoi ? » + objectifs + « Réinitialiser » (2–3 écrans, plus en progression) | **améliorations seules** (≈ 1 écran : 660–780 px mesurés) |
| **Boutique** | Matériaux · Runes · Bombes · Pioche · Gemmes · Boosts | + rayon **📦 Coffres** (après Bombes, rayons payés en pièces) : cartes des coffres, « Récompenses et chances », puis le guide « Où dépenser quoi ? ». Visible aussi pour les invités |
| **Quotidien** | connexion · historique · missions du jour | + section **🎯 Objectifs personnels** sous les missions, **repliée** avec compteur `n/5` ; objectifs à faire d'abord ; état déplié gardé pendant la visite |
| **Saison** | — (bouton 👥 flottant sur l'écran de minage) | bouton **👥 Duo** (Compagnies) dans la ligne du haut, à côté de « Fin dans… », visible sur les 3 onglets ; plus de bouton sur le minage |
| **Paramètres** | — | section **⚠️ Zone sensible** repliée en bas → « Réinitialiser la partie » (même confirmation qu'avant) |
| Liens d'annonces | `upgrades` pour les coffres | nouvel écran `chests` → Boutique › 📦 Coffres (panel 📰 et changelog) ; l'annonce des coffres #147 pointe désormais vers ce rayon |

Accès directs conservés : guide « Où dépenser quoi ? » (Coffres → rayon Coffres), raccourcis bombe/rune/recharge →
leur rayon, fiches du HUD → Amélios, lien « badges » de Collection, rayon de Boutique mémorisé pour la session,
onglet d'origine gardé à l'ouverture d'une vue de l'en-tête. Aucun sous-menu ajouté (un rayon de plus dans une barre
d'onglets existante, une section repliée, un bouton dans une ligne existante).

## 3. Changements réalisés

- `public/index.html` : vue Amélios réduite à la liste ; pastille `#badge-season`.
- `public/js/main.js` : rayon `chests` dans `SHOP_TABS` (+ `_shopPanelHtml` / `_renderShopPanel`) ; `_goToShop('chests')`
  et `_whatsNewGo('chests')` → `_openShopTab('chests')` ; objectifs rendus par `renderDaily` (section `<details>`),
  `handleQuestsCompleted` les re-rend dans Quotidien (plus de pastille Amélios : la récompense est déjà versée) ;
  réinitialisation rendue et reliée dans `renderSettings` (`_onResetClick`, `confirm` inchangé) ; emplacement
  `#season-co-slot` dans `renderSeasonView`.
- `public/js/companies.js` : `mountEntry(host)` place le bouton dans Saison ; plus d'ajout à `#block-container` ;
  `deps.onAlert` → pastille Saison.
- `public/css/style.css`, `public/css/companies.css` : section Objectifs, zone sensible, rayon Coffres, bouton 👥 en puce.
- `public/js/i18n.js` (FR/EN/NL/ES) + `i18n/it.json` / `public/js/locales/it.js` (pilote italien, traduit sans IA) :
  aide « Coffres » et « Améliorations » mises à jour (`{tab_shop}`, `{tab_daily}`), « 🎯 Objectifs personnels »,
  « Voir les coffres », « ⚠️ Zone sensible » + phrase courte.
- `server/news.js` : `APP_LINKS` + `chests` ; `public/js/news.js` : libellé et pictogramme du lien.
- `docs/UX-MOBILE.md` : ligne Amélios de l'inventaire §5 marquée traitée.
- Tests : `test/navigation-155.test.js` (7 tests) ; mis à jour : `shop-guide`, `help`, `ui-icons`, `shop-tabs-134` ;
  e2e : `test/e2e/navigation-155.e2e.js` (nouveau), `shop-guide.e2e.js` et `chest-loot-147.e2e.js` adaptés.

**Aucun changement économique** : prix, tables, limites, routes serveur des coffres et des améliorations intacts
(achat toujours par `POST /api/me/shop/chest/open`). Aucune migration de base.

## 4. Procédure de test (développeur)

```
npm test
NODE_ENV=development DB_FILE=test-155.sqlite PORT=3155 ADMIN_SECRET=<secret de test> node server/index.js
DIG_E2E_BASE=http://127.0.0.1:3155 DIG_E2E_ADMIN=<secret de test> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/navigation-155.e2e.js
```

## 5. Vérifications

Trois contrôles distincts :
- **Tests locaux** : `npm test` complet vert sur la branche (1 784 OK, 0 échec) puis sur la release du SHA exact
  `0a62368` **sans fichier de clé IA** (`HOME` temporaire) : 1 784 OK, 0 échec ; `node scripts/check-player-changelog.js` :
  78 entrées valides ; pilote italien 100 % (0 erreur).
- **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/50596546825 (`develop`, `0a62368`) → **success**.
- **Version réellement servie** : `/api/version` = `1.0.0+0a62368` sur dig.lodygames.com et dig.lodylands.com.

Parcours e2e (Chromium, base de test) : **80 contrôles OK, 0 KO, aucune erreur JS** — 320×640, 390×844, 1280×900 ;
FR (nouveau joueur, ancien joueur avec 3 objectifs faits), EN 320, NL 390, ES 390, invité 390 :
Amélios seules · Boutique › Coffres (1er bouton « Ouvrir » visible sans défilement, « Récompenses et chances » s'ouvre)
· Quotidien › Objectifs repliés sous les missions, compteur juste (0/5, 3/5), état gardé · Saison › 👥 visible en
haut et ouvre la fenêtre, absent du minage · Paramètres › zone repliée, confirmation refusée = partie intacte ·
annonce `chests` → rayon Coffres. (Sur 2 comptes neufs NL/ES, les compagnies n'avaient pas encore répondu au
moment du passage : bouton absent, comportement attendu quand le module est fermé.)

### Recette UX (docs/UX-MOBILE.md)

| Critère | Tenu ? |
|---|---|
| U1 action visible | ✅ Amélios, rayon Coffres (bouton à y≈330–400 px), Saison 👥 (y≈159–232) |
| U2 débordement | ✅ aucun (mesuré) |
| U3 pas de long texte | ✅ objectifs et zone sensible repliés ; une phrase courte |
| U4 libellés courts, 4 langues | ✅ captures FR/EN/NL/ES |
| U6 cohérence | ✅ rayon = même onglet que les autres, 👥 = même puce que « Fin dans… », section repliée = modèle de l'historique Quotidien |
| U9 densité | ✅ Amélios ≈ 1 écran (au lieu de 2–3) |
| U10 illustrations | — aucun nouvel écran à illustrer : pictogrammes existants (atelier #67) réutilisés ; **aucun appel IA** |
| U11 consentements | ✅ confirmation de réinitialisation inchangée |
| U12 navigation | ✅ aucun sous-menu ajouté, accès directs et rayon mémorisé conservés |
| U5 zones tactiles | ➖ inchangé (lot A de l'audit #139 : « ? » 28 px) |

Captures revues : Boutique › Coffres 320 et PC, Quotidien › Objectifs 390, Saison 320, Paramètres 320.

## 6. Déploiement

- SHA déployé : **`0a62368`** (457f4bf → 0a62368, `npm ci` non nécessaire, lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261220-084347-pre-deploy-0a62368.sqlite`.
- Copie de la base de production démarrée avec la release (port 3122) : `/health` ok, version `1.0.0+0a62368`,
  empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** avant/après démarrage ; copie supprimée. Aucune migration.
- Après déploiement : les deux domaines → 200 et `1.0.0+0a62368` ; `journalctl -u dig` sans erreur ;
  `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement ; essai Chromium invité
  en production 390×844 et 1280×900 : Amélios sans coffres/réinitialisation, Boutique › Coffres (3 coffres),
  Quotidien › Objectifs `0/5`, aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 457f4bf` + `sudo systemctl restart dig` (code seul, aucune donnée touchée).

**Test fonctionnel à faire par le propriétaire (téléphone puis PC)** :
1. Onglet **Amélios** : seulement les cartes d'amélioration (plus de coffres, objectifs ni « Réinitialiser »).
2. 🛒 **Boutique → 📦 Coffres** : les 3 coffres, « Récompenses et chances », achat comme avant ; en bas, « Où dépenser quoi ? ».
3. **Quotidien** : sous les missions, « 🎯 Objectifs personnels 3/5 » replié → toucher pour déplier.
4. **Saison** : bouton « 👥 Duo » à côté de « Fin dans… » → fenêtre des compagnies ; plus de 👥 sur l'écran de minage.
5. ⚙️ **Paramètres** → en bas « ⚠️ Zone sensible » → « Réinitialiser la partie » demande confirmation (**annuler**).
6. Cloche → l'annonce « Écrans rangés » → bouton « Voir les Améliorations » ; l'annonce des coffres (bombes/runes) → « Voir les coffres ».

Classement : **Après lancement** (confort de navigation ; aucun blocage du MVP).

## 7. Choix techniques faits seul

- Rayon Coffres placé après Bombes (rayons payés en pièces groupés) ; liste des coffres avant le guide (action d'abord).
- Objectifs **repliés** par défaut (la récompense est versée automatiquement avec un message : rien à réclamer),
  objectifs à faire listés d'abord ; compteur en chiffres seuls (rien à traduire).
- Plus de pastille sur Amélios à l'accomplissement d'un objectif (elle n'indiquait aucune action à faire).
- Bouton Compagnies : réutilise l'élément et le libellé court existants (« 👥 Duo ») déplacés dans la ligne du haut de
  Saison ; pastille rouge sur l'onglet Saison pour une invitation (avant : point sur le bouton du minage).
- Lien d'annonce `chests` ajouté (liste fermée côté serveur) pour que l'annonce #147 mène au bon rayon.
- Pas d'annonce 🔜 Bientôt : le chantier est démarré et livré dans la même session (rien « à venir » à annoncer) ;
  le changelog `2026-12-20-navigation-simplifiee` (major, sans `replacesSoon`) annonce la livraison.
- Aucun drapeau, aucune exception #139 concernés (navigation et UX seulement) : `beta-flags-audit` non nécessaire.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Les données de ta capture — Pioche 15 / Chance 12 / Sac 12 au maximum,
Auto-Dig 5 → 35 gemmes pour un solde de 15, ≈ 14 M de pièces — ont été **transmises à #129** pour la simulation
de progression gratuite et d'éventuels coûts mixtes ; aucun barème touché.)

## 9. Reste à faire / suites proposées

- Lot A de l'audit #139 (zones tactiles des « ? », barre des compteurs sur 2 lignes à 320 px) — non traité ici.
- #129 : usage des pièces accumulées en fin de progression (décision économique).
- Changelog joueur : `server/content/changelog/2026-12-20-navigation-simplifiee.json` (ajouté) ;
  `2026-12-20-coffres-boutique-bombes-runes.json` : lien `upgrades` → `chests`.
- API IA : aucun appel IA.
