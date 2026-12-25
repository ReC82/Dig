# Ticket #167 — [P3][DA] Rattrapage graphique progressif — lot 1

Lien : https://github.com/ReC82/Dig/issues/167

## 1. État réel

**Déployé en production (SHA `5339ed1`) — en attente de recette.** Lot 1 sur N (chantier progressif, P3 opportuniste,
lancé alors qu'aucun ticket P0/P1/P2 n'était prêt dans la file).

## 2. Résultat — lot 1 : les 3 cibles signalées par le propriétaire

| Cible | Avant (audit) | Après |
|---|---|---|
| Onglet **Village** (barre du bas) | emoji 🏡, **pas raccordé à l'atelier** (seul onglet sans `data-ui-icon`) | chaumière toit rouge sur une parcelle d'herbe, cohérente avec la maison niveau 1 du village |
| Icône ronde **Runes** à droite du bloc | emoji 🔮 (le même que « Fragments ») | pierre gravée d'une rune violette lumineuse ; grisée sans stock, halo violet quand une rune est active (inchangé) |
| Onglet **🥚 Objets spéciaux** (Collection → Inventaire) | emoji 🥚 | œuf mystère fêlé, lueur dorée, nid de paille — ne montre aucune espèce |

Audit : aucune des trois n'avait de visuel IA (aucune image dans l'atelier pour ces emplacements). Une vignette
d'actualité « runes » IA existait (`public/assets/news/v1/runes-256.webp`) ; comparée à taille réelle (30 px), son glyphe
fin se lit moins bien que la nouvelle rune à glyphe unique et épais → nouvelle image gardée (coût du doublon : 0,08 USD).

Aucun changement de gameplay, prix, taux, inventaire ni visuel mystère.

### Changements

- `server/uiIcons.js` : 3 nouvelles cibles de l'atelier `ui:village` (nav), `ui:runes` (minage), `ui:objets_speciaux`
  (sections), avec consignes d'illustration. Identifiants stables : le propriétaire les retrouve dans
  🎨 Atelier d'icônes (filtre Zone) avec historique, réutilisation et retour arrière.
- `tools/icons/generate-ui-icon.js` (nouveau) : génération hors ligne d'UN pictogramme par commande, même pipeline que
  l'atelier (prompt pictogrammes, contrôles `process.js`, WebP 256), sur une base de TRAVAIL ; export dans
  `art/ui-icons/<id>-<sha>.webp` + `art/ui-icons/provenance.json` (prompt, modèle, coût, contrôles).
- `server/iconStudio.js` : `importPreparedUiIcons()` au démarrage — vérifie l'empreinte, range l'image dans l'atelier
  (générée + validée, coût journalisé) et **l'applique une seule fois**, seulement si le pictogramme n'a jamais été
  appliqué ni ramené à l'emoji dans le panel. Un retour arrière du panel n'est jamais rejoué. `DIG_PREPARED_UI_ICONS=0`
  désactive l'import. Rien n'est supprimé.
- Jeu : `public/index.html` (onglet Village raccordé), `public/js/runes.js` (icône ronde), `public/js/monuments.js`
  (onglet Objets spéciaux, `data-ui-lead`), CSS (`style.css` 34 px dans le bouton de 48 px, `monuments.css`).
  Repli permanent sur l'emoji d'origine (image absente, hors ligne, erreur de chargement — testé).
- `docs/DA-RATTRAPAGE-167.md` (nouveau) : **registre durable des cibles** (lot 1 livré, 26 pictogrammes restants,
  autres familles, réutilisations sans coût, lot 2 proposé).
- Changelog joueur : `server/content/changelog/2026-12-25-nouvelles-icones-lot1.json` (feature, minor, tous, lien
  Minage). Pas d'annonce Bientôt (rattrapage graphique, pas une fonctionnalité).

## 3. SHA et procédure de test

- Branche `feature/167-rattrapage-graphique`, commit `7c7898f` ; **SHA sur `develop` : `5339ed1`** (merge `--no-ff`).
- `npm test` ; `node --test test/ui-icons-prepared-167.test.js test/ui-icons.test.js`.
- Parcours navigateur : `NODE_ENV=development DB_FILE=test-167.sqlite PORT=3167 ADMIN_SECRET=… node server/index.js`
  puis `DIG_E2E_BASE=http://127.0.0.1:3167 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/ui-icons-167.e2e.js`.

## 4. Vérifications

- **Tests locaux** : `npm test` 1903/1903 (branche) ; release `5339ed1` 1903/1903 **sans fichier de clé IA**
  (`HOME` temporaire).
- **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/51704609294 — `develop` `5339ed1` — **success**.
- **Version servie** : `/api/version` = `1.0.0+5339ed1` sur dig.lodygames.com et dig.lodylands.com (200).
- Nouveaux tests : `test/ui-icons-prepared-167.test.js` (provenance/empreintes/WebP 256 transparent, import unique,
  retour à l'emoji du panel respecté, coûts non dupliqués, empreinte modifiée ignorée, raccords du jeu) ;
  `test/ui-icons.test.js` (raccordement étendu à runes.js/monuments.js).
- e2e Chromium `test/e2e/ui-icons-167.e2e.js` : **34/34 OK** (320×640, 390×844, 1280×900 ; repli emoji ; aucune erreur
  JS ; aucun débordement) ; redémarrage du serveur de test : aucun nouvel import (idempotent).
- Données joueurs : aucune écriture hors tables de l'atelier (`icon_studio_assets/events/calls`) ; empreintes
  identiques avant/après démarrage sur copie de la base ; après déploiement, comptes et hachages de `users`, `seasons`,
  `leagues` identiques à la sauvegarde, `quick_check` ok.

## 5. Déploiement

- SHA déployé : **`5339ed1`** (ffdd5c3 → 5339ed1, npm ci inutile). Sauvegarde vérifiée :
  `~/backups/dig/dig-20261225-030718-pre-deploy-5339ed1.sqlite`.
- Journal : `[icon-studio] 3 pictogramme(s) préparé(s) rangé(s) dans l'atelier, appliqué(s) en jeu : village, runes,
  objets_speciaux` ; `/api/ui-icons` sert les 3 ; les 3 images répondent 200 `image/webp` (~14 Ko).
- Retour arrière : par icône, panel → 🎨 Atelier d'icônes → cible → pictogramme d'origine (définitif) ; code :
  `git reset --keep ffdd5c3` + redémarrage (les icônes redeviennent des emoji, rien à restaurer en base).

### Test fonctionnel à faire par le propriétaire (Ctrl+F5 ou relance de l'appli)

1. Barre du bas : l'onglet **Village** montre la petite chaumière (même taille que les autres onglets).
2. Écran de minage : le bouton rond à droite du bloc montre la **pierre gravée violette** ; sans rune elle est grisée et
   ouvre Boutique → Runes ; avec une rune active, halo violet et pastille des blocs restants.
3. Collection → Inventaire : l'onglet **Objets spéciaux** commence par l'**œuf mystère** (plus d'emoji 🥚).
4. Panel → 🎨 Atelier d'icônes : les 3 cibles apparaissent (zones Navigation, Minage, Titres de sections), image
   « validée » et « en jeu », coût journalisé.

Classement : **Après lancement** (cosmétique).

## 6. Recette UX (U1–U14)

- Tenus : lisible à 26–34 px sur fond sombre, contraste correct (violet/crème sur ardoise) ; zones tactiles inchangées
  (bouton runes 48 px, onglets ≥ 36 px) ; libellés et noms accessibles conservés ; aucun texte ajouté ; WebP 256 ~14 Ko ;
  repli emoji ; cache : URL immuable par empreinte, liste `/api/ui-icons` sans cache. U13 tenu pour les 3 cibles.
- U14 : aucune animation ajoutée (icônes statiques ; les états actif/inactif existants s'appliquent à l'image).
- Limite : sur une base de test où les autres onglets sont encore des emoji, le libellé « Village » est ~4 px plus bas ;
  en production tous les onglets sont des images de même taille CSS.
- Placeholders restants : voir `docs/DA-RATTRAPAGE-167.md` (26 pictogrammes `ui:` sans image, bombes en emoji).

## 7. API IA

3 appels image `gpt-image-2.5-sunburst` (une image par appel, aucun nouvel essai, aucun refus) : 3 × 0,0822 =
**0,25 USD** estimés (provenance `art/ui-icons/provenance.json`). `node tools/icons/ai-usage.js` : « 2026-12 : 14.84 USD
estimés — aucun garde-fou mensuel local · aucun refus insufficient_quota en cours » (14.59 avant).

## 8. Choix techniques faits seul

- **Atelier plutôt qu'assets statiques** : cibles `ui:` du registre existant (consigne du ticket : réutiliser l'atelier,
  ses IDs et son historique) → le propriétaire peut régénérer, réutiliser ou revenir à l'emoji depuis le panel.
- **Application au démarrage, une seule fois**, sur le modèle de `importPreparedImages` (#165) ; jamais sur une cible
  déjà touchée dans le panel.
- Rune : nouvelle image gardée plutôt que la vignette d'actualité (lisibilité à 30 px).

## 9. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Si une des 3 icônes ne plaît pas : panel → Atelier → « pictogramme
d'origine » ou nouvelle proposition ; le lot suivant en tiendra compte.)

## 10. Reste à faire (lots suivants, P3 opportuniste)

Lot 2 proposé (≤ 6 images) : médailles argent/bronze (compléter la série de l'or), icônes des bombes, réutilisations
sans coût (`quete_coins100` ← pièces, `quete_find_gem` ← gemmes, `coffres` ← coffre simple). Détail et statuts :
`docs/DA-RATTRAPAGE-167.md`.

## 11. Nettoyage de fin de ticket (#138)

**Nettoyage fin de ticket #167** : 3 élément(s) supprimé(s) (193.1 Mo) · libre 23.51 Go → 23.70 Go · conservés 0 · échecs 0
- supprimé : dossier de session `/tmp/dig-session-167-…` (7.7 Mo)
- supprimé : base de test du worktree `ticket-167/server/data/test-167.sqlite` (5.1 Mo)
- supprimé : worktree du ticket `/home/ubuntu/dig-worktrees/ticket-167` (180.3 Mo) — branche conservée
