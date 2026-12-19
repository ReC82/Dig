# Ticket #149 — Village : tileset terrain naturel et maison niveau 1 générés par IA

Lien : https://github.com/ReC82/Dig/issues/149 · branche `feature/149-village-tileset-ia`

## 1. État réel (19/12/2026)

**Déployé en production (SHA `4d4f78f`, 19/12/2026 13:46 Bruxelles) et actif pour tous les joueurs inscrits — en attente de recette.** Le village était déjà public (#136) ; aucun drapeau n'a été modifié. Les nouveaux visuels s'affichent pour tous dès le rechargement de la page.

Base : GO explicite du propriétaire du 19/12 12:47 (corps du ticket) : génération IA payante autorisée pour ce lot seulement, déploiement et activation pour tous les inscrits après tests (#139) sans attendre la validation humaine des images.

Chronologie : GO 12:47 → ticket découvert par digorch 12:52 → session démarrée 12:52 → mail « Travail démarré » envoyé 12:56 → 5 images générées entre 12:57 et 12:59 → intégration et tests → déploiement (section 6).

## 2. Ce qui change pour les joueurs

Onglet **🏡 Village** (déjà public pour les inscrits depuis le 17/12) :

- **Sol naturel** : toute la carte est couverte d'une herbe low-poly peinte, avec quatre variantes (herbe 56 %, herbe fleurie 20 %, cailloux 14 %, tache de terre 10 %). La répartition dépend **uniquement des coordonnées** : elle est identique pour tous les joueurs et à chaque ouverture, sans tirage ni « reroll ». Raccords invisibles sur les quatre côtés et entre variantes, sans bordure ni grille peinte dans l'image.
- **Terrain acquis / achetable / verrouillé** : même sol partout. Le terrain acquis est en pleine lumière. Une parcelle achetable est assombrie, avec un bord pointillé doré et un ➕. Une parcelle verrouillée est nettement voilée, avec un 🔒. Les mesures sont en section 5.
- **Grille et limites** : en vue normale, grille légère au zoom moyen et fort ; grille marquée en placement/déplacement **et** sur la parcelle sélectionnée. Les bords de parcelles, l'aperçu vert ✓ / rouge ✕ et les croix sur les cases fautives sont inchangés.
- **Maison niveau 1** : image originale low-poly (toit de tuiles terre cuite, colombages bois, soubassement et cheminée en pierre, porte et deux fenêtres), à **fond réellement transparent**. Elle est posée dans son **emprise 4×4 inchangée**, sur une petite terre tassée avec une ombre de contact. **Aucun pictogramme superposé** ; le cadre jaune de sélection est conservé.
- Les autres bâtiments (Entrepôt, Atelier, etc.) gardent leur dessin actuel, en attendant leurs visuels.
- **Secours** : si les images ne se chargent pas (réseau, ancien navigateur), la carte reprend exactement l'ancien dessin vectoriel. Ce cas est testé (captures « avant »).
- Rien d'autre ne change : règles, prix, emprises, parcelles, positions et données sont identiques.

Changelog joueur : `server/content/changelog/2026-12-19-village-nouveaux-decors.json` (feature, minor, inscrits, ouvre l'onglet Village), publié 10 min après la mise en service. Onglet 🔜 Bientôt : aucune annonce ne correspondait à ce lot. L'annonce `village-evolutions` (évolutions de la maison) reste dans Bientôt, car ces niveaux sont toujours inactifs.

### Captures avant / après (Chromium, serveur de test)

| | Avant (dessin vectoriel) | Après (#149) |
|---|---|---|
| Smartphone 390×844, vue | ![](img/2026-12-19_ticket-149-mob-avant-vue.webp) | ![](img/2026-12-19_ticket-149-mob-apres-vue.webp) |
| Smartphone, placement Entrepôt | ![](img/2026-12-19_ticket-149-mob-avant-placement.webp) | ![](img/2026-12-19_ticket-149-mob-apres-placement.webp) |
| Smartphone, parcelle sélectionnée | ![](img/2026-12-19_ticket-149-mob-avant-selection.webp) | ![](img/2026-12-19_ticket-149-mob-apres-selection.webp) |
| PC 1280×900, vue | ![](img/2026-12-19_ticket-149-pc-avant-vue.webp) | ![](img/2026-12-19_ticket-149-pc-apres-vue.webp) |
| PC, zoom ×4 | ![](img/2026-12-19_ticket-149-pc-avant-zoom.webp) | ![](img/2026-12-19_ticket-149-pc-apres-zoom.webp) |

Mosaïques de contrôle : 5×5 avec la répartition réelle par coordonnées ![](img/2026-12-19_ticket-149-mosaic-5x5.webp) · pire cas, où chaque variante touche chaque autre ![](img/2026-12-19_ticket-149-mosaic-variants-4x4.webp) · herbe de base 3×3 en taille réelle ![](img/2026-12-19_ticket-149-mosaic-grass-3x3-full.webp)

## 3. Génération IA : modèle, appels, coût

Outil : `tools/village/generate-asset.js` (pipeline existant `tools/icons/openai-images.js`). La clé est lue sur place, jamais affichée ni journalisée. Une image par commande, aucun nouvel essai automatique. Chaque image a été contrôlée visuellement avant de lancer la suivante. Journal dédié : `~/.local/state/dig-icons/village-149.jsonl`, aussi recopié dans le journal commun avec `source: village-149`.

| # | Heure (UTC) | Asset | Modèle / point d'accès | Référence | Durée | Coût estimé |
|---|---|---|---|---|---|---|
| 1 | 11:57:04 | herbe | gpt-image-2.5-flare / generations, high, opaque | — | 22,8 s | 0,0711 USD |
| 2 | 11:57:34 | herbe fleurie | gpt-image-2.5-sunburst / edits, high, opaque | herbe | 32,5 s | 0,0814 USD |
| 3 | 11:58:09 | terre | gpt-image-2.5-sunburst / edits | herbe | 37,2 s | 0,0814 USD |
| 4 | 11:58:50 | cailloux | gpt-image-2.5-sunburst / edits | herbe | 30,0 s | 0,0814 USD |
| 5 | 11:59:22 | maison niv. 1 | gpt-image-2.5-flare / generations, high, transparent | — | 23,7 s | 0,0711 USD |

**Total : 5 appels, 5 réussis, 0 régénération, 0,3864 USD estimés.** L'estimation vient de l'usage renvoyé par l'API multiplié par les tarifs configurés localement ; la facture réelle est celle du tableau de bord OpenAI (clé partagée, voir #40). Aucun autre asset généré, l'autorisation n'a pas été étendue. Sources maîtresses 1024 px conservées dans `art/village/v1/source/`.

## 4. Changements techniques

- `tools/village/process-assets.js` : post-traitement **déterministe**, sans réseau.
  1. L'herbe de base est rendue répétable par un fondu enchaîné **séparable** avec sa copie décalée d'une demi-largeur, en x puis en y. Le mélange de deux images périodiques en x, avec un poids qui ne dépend que de y, reste périodique : le raccord est exact sur les quatre côtés.
  2. Les variantes sont ramenées à la teinte moyenne de l'herbe, puis fondues dedans par un **masque rond**, nul près des bords et dans les coins. Toutes les variantes ont donc les mêmes bords que l'herbe de base (« même fond commun »), et n'importe quelle combinaison de voisines raccorde. La tache de terre garde son contour naturel.
  3. Exports WebP : sol 512 et 128 px, maison 768 et 256 px (alpha conservé, maison posée en bas d'une toile carrée). Total **228 Ko** chargés.
- `public/js/villageAssets.js` (nouveau, partagé navigateur/outils) : **catalogue de visuels extensible** avec `TERRAIN` (variantes et poids), `BUILDINGS` (par type ou `kind`, et par niveau ; un niveau sans image prend le niveau inférieur) et `NATURE` (emplacement vide pour les futurs arbres et rochers #136/#142). Il contient aussi `terrainAt(x, y)` (hachage stable), le chargement paresseux et le choix de résolution selon le zoom. Ajouter une maison niveau 2 ou un bâtiment = déposer ses WebP et ajouter une ligne, puis augmenter `ASSET_VERSION` (fichiers mis en cache un an).
- `public/js/village.js` : `_terrain()` dessine le sol par morceaux de 2×2 cases (léger recouvrement, aucun fil clair entre tuiles, tout ou rien) ; `_drawBuilding()` affiche l'image ou reprend `_building()` (vectoriel). Les teintes et la grille ont été adaptées. Rendu toujours à la demande, un seul redessin quand une image arrive.
- `public/index.html` : `js/villageAssets.js` chargé avant `village.js`.
- Aucun changement serveur, base, règle, prix ni drapeau.

## 5. SHA, tests et vérifications

- Commit `7767c66` sur `feature/149-village-tileset-ia` ; **develop `4d4f78f`** (merge, arbre identique à la branche testée).
- `npm test` **1692/1692** dans le worktree, **sans fichier de clé IA** (`HOME` temporaire). Nouveau `test/village-assets-149.test.js` (5 tests) :
  - répartition stable et figée par coordonnées, proportions proches des poids ;
  - raccords des quatre côtés de chaque texture (ratio < 1,6 ; mesuré 1,16 à 1,40, ≈ 1 = invisible) ;
  - bords des variantes identiques à l'herbe (écart < 4/255 ; mesuré 1,4 à 2,1, compression WebP) ;
  - poids des fichiers, maison à vrai canal alpha posée en bas ;
  - script chargé avant le village, avec secours vectoriel.
- Release (worktree détaché sur `4d4f78f`, `npm ci` propre) : `npm test` **1692/1692**, sans fichier de clé IA. Un premier passage a été arrêté par la limite de 10 min de l'outil d'exécution ; il a été relancé en entier, sans orphelin.
- E2E Chromium `test/e2e/village-149.e2e.js` : **64/64**, PC 1280×900 et smartphone 390×844 tactile (DPR 2), en deux phases (« avant » avec le catalogue de visuels bloqué = secours, « après »). Points vérifiés :
  - les 10 WebP sont bien chargés (228 Ko) ;
  - sol acquis texturé (écart-type de luminance 7,5 à 10) ;
  - toit terre cuite mesuré dans l'emprise de la maison ;
  - verrouillé nettement plus sombre que l'acquis, achetable entre les deux ;
  - zoom par boutons, glisser (souris et doigt CDP) qui déplace la vue sans rien sélectionner ;
  - **temps de dessin 0,3 à 0,4 ms** par image ;
  - tape sur une parcelle achetable → sélection et grille visible ; placement Entrepôt (aperçu vert ✓, grille marquée) puis annulation ;
  - **données du village identiques** avant/après l'affichage et entre les deux phases ;
  - aucun débordement horizontal, aucune erreur JavaScript.
- Remarque d'essai, hors sujet du ticket : dans l'e2e, le solde affiché retombe à 0 après rechargement. C'est le refus serveur du solde injecté côté client par le script de test (la même astuce est utilisée dans d'autres e2e). Les achats du village ont bien été débités, selon le journal du serveur. Ce lot ne touche ni sauvegarde ni portefeuille.
- GitHub Actions :
  - branche `7767c66` ✅ success (https://github.com/ReC82/Dig/actions/runs/50486845043) ;
  - develop `4d4f78f` ✅ success (https://github.com/ReC82/Dig/actions/runs/50486854577) ;
  - `main` `4d4f78f` : voir le commentaire du ticket.
- Drapeaux (`beta-flags-audit.js`, lecture seule) : inventaire inchangé avant/après (17 lignes, 1 restreinte documentée `creatures`, 0 à examiner) ; `village` public.
- Données joueurs : aucune écriture, aucune migration ; affichage seulement.

## 6. Déploiement

- Copie de la base de production démarrée avec la release (port 3122, `NODE_ENV=production`) : `/health` OK, version `1.0.0+4d4f78f`, assets servis. **Empreintes identiques** avant/après démarrage pour users, user_saves, season_rankings, seasons, leagues, player_click_tracking, inventory_stock, village_plots, village_parcels et village_buildings (la copie contient 1 village réel). Copie supprimée.
- Aucune génération IA en cours au moment du déploiement (vérifié).
- Avance rapide de `main` `8942568` → `4d4f78f` (sans `--force`). Inclut aussi les commits déjà intégrés dans develop depuis le 18/12 : études et rapports #140/#142 et outil d'étude #148, sans effet sur le jeu.
- `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261219-134601-pre-deploy-4d4f78f.sqlite`, `npm ci` inutile, santé et version OK.
- Après déploiement :
  - dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+4d4f78f` ;
  - `terrain-grass-512.webp` servi en `image/webp` ;
  - journal sans erreur ; `quick_check` ok ;
  - empreintes joueurs **identiques** à la sauvegarde pré-déploiement ;
  - visiteur en production (390×844 et 1280×900) : catalogue `149-1` chargé, `/api/village` → 401, aucune erreur JavaScript ;
  - aucun compte réel utilisé.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 8942568` puis `sudo systemctl restart dig` (aucune migration, aucune donnée à restaurer). Retour partiel sans redéploiement impossible ; mais si une image posait problème, il suffirait de la retirer : le village repasse alors au dessin vectoriel.

**Test à faire en jeu (propriétaire), téléphone en portrait puis PC :**
1. Ouvrir **🏡 Village**. Attendu : herbe naturelle sur toute la carte, avec quelques fleurs, cailloux et taches de terre, aucune couture visible ; la maison au toit de tuiles sur la première parcelle, sans pictogramme 🏠.
2. Zoomer au maximum (pincer / molette / ＋) puis dézoomer (⤢). Attendu : textures nettes de près, fluides de loin, mêmes motifs aux mêmes endroits après fermeture et réouverture.
3. Toucher une parcelle ➕ : bord doré, grille visible, fiche d'achat. Les parcelles 🔒 sont nettement plus sombres.
4. « 🔨 Construire » → un bâtiment : grille marquée, aperçu vert ✓ / rouge ✕ comme avant ; « Annuler ».
5. Vérifier que parcelles, maison et bâtiments n'ont pas bougé.

Classement : **Après lancement** (amélioration visuelle, non bloquante pour le MVP public).

## 7. Choix techniques faits seul

- Une tuile de texture couvre 2×2 cases : touffes lisibles au zoom fort, sans motif répétitif visible au zoom faible. Les limites de tuiles tombent sur les lignes de grille.
- Variantes produites par **édition avec l'herbe en référence** : même palette, échelle et lumière, ce qui rend le fondu au bord invisible.
- Même sol pour tous et partout, y compris hors terrain, plutôt qu'une graine par joueur : c'est la « répartition stable par coordonnées, même fond initial commun » demandée. La graine par parcelle (#136) reste réservée aux futures ressources.
- Maison « vue de haut légèrement inclinée », la convention des jeux de construction : la façade reste lisible et le toit occupe l'emprise. Image acceptée du premier coup (fond vérifié réellement transparent : 0,2 % de pixels semi-transparents, coins à alpha 0), donc aucune régénération.
- Journal de dépense dédié au lot, pour que le plafond local s'applique au seul lot et que le coût soit traçable. Ce plafond (`openai.env`) n'a pas été modifié.
- WebP seul (pas de PNG) avec secours vectoriel : tous les navigateurs ciblés lisent le WebP.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Avis bienvenu, sans urgence :
1. Proportions des variantes (56/20/14/10) : à garder (recommandé) ou à ajuster ? Le réglage est dans `villageAssets.js`, mais il redistribue le sol de tout le monde.
2. Prochains visuels (Entrepôt, Atelier, maison niveaux 2+, arbres) : chacun demande une nouvelle autorisation de génération.

## 9. Reste à faire

- Visuels des autres bâtiments et des niveaux de maison (catalogue prêt, rien de généré).
- Éléments naturels (#136/#142) : emplacement `NATURE` prévu, non développé.

## 10. Digorch : absence d'activité nocturne

La dernière session (#142) s'est terminée le 18/12 à 17:49 (Bruxelles) ; son mail de livraison est parti dans la minute. Ensuite, **aucun ticket n'était READY** : la file ne contenait que des tickets en attente de recette, bloqués ou terminés. Le superviseur est resté actif (mode RUNNING, 0 session en erreur), le quota Claude était à 1 % et aucun disjoncteur n'était déclenché. #149 a été créé à 12:48, découvert par synchronisation à 12:52, et la session a démarré dans la même minute. Aucun processus concurrent n'a été relancé.

## 11. Hygiène du stockage

`node scripts/storage-hygiene.js end-ticket 149 --apply` :

**Nettoyage fin de ticket #149** : 1 élément(s) supprimé(s) (37.2 Mo) · libre 25.04 Go → 25.08 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-149-zPD7DL (37.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-149 — worktree du ticket conservé, supprimé ensuite par `git worktree remove` une fois le rapport intégré (branche conservée)

Worktree de release `release-4d4f78f` supprimé ; serveurs de test (3101, 3122) arrêtés.
