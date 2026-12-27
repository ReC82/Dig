# Ticket #174 — [P3][UX Minage] Détail du bloc plus compact — synthèse et catégories de bonus

Lien : https://github.com/ReC82/Dig/issues/174 · Branche `feature/174-detail-bloc-compact` · Session DIGORCH du 26/12/2026

## 1. État réel

**Déployé en production (SHA `75f5ae4`) le 26/12 à 06:56 — en attente de recette du propriétaire.** Classement : **Après lancement** (confort, aucune règle ni donnée touchée).

## 2. Résultat

Toucher les dégâts ou les pièces sous le bloc ouvre toujours « 🔎 Détail du bloc », mais la page est désormais :

- **deux onglets, ⛏ Pioche et 💰 Pièces**, ouverts selon la pastille touchée. Chaque onglet affiche son **total réel**
  (dégâts du prochain coup, crédit final du bloc) ; ils restent collés en haut pendant le défilement ;
- **Pioche** : dégâts de base → reliques → dégâts de la pioche → souvenirs → trophées → Pionnier → forge → total du coup
  (ordre du moteur), puis coups nécessaires, charges et Auto-Dig à part ;
- **Pièces** : pièces du bloc sans bonus → multiplicateurs → arrondi → souvenirs et trophées en % → récompense prévue →
  crédit final ;
- **catégories repliées** avec nombre et sous-total (« Souvenirs (48) +1,44 »). Une source seule dans sa catégorie reste
  affichée directement. Souvenirs rangés par mois, du plus récent au plus ancien ;
- **« N bonus pas appliqués ici »** replié, rangé en « Pour un autre bloc » et « Pas en ce moment », avec la raison ;
- « Pioche économe » liste maintenant ses sources (la fiche ne montrait que le total) ;
- les textes explicatifs sont derrière « ? » ou dans la section dépliée ; la fiche rouvre toujours repliée.

**Avant / après** — même compte (60 souvenirs, 3 trophées), mêmes totaux (9,47 dégâts ; 9 642,40 pièces) :

| Écran | Hauteur avant | Après, Pioche | Après, Pièces |
|---|---|---|---|
| 320 × 640 | 10 279 px | 785 px | 824 px |
| 390 × 844 | 7 776 px | 702 px | 735 px |
| 1280 × 900 | 7 655 px | 702 px | 651 px |

Captures : `docs/claude-reports/img/2026-12-26_ticket-174-avant-apres-390.png` et `…-apres-320-pc.png`.

| Fichier | Changement |
|---|---|
| `public/js/hudSheets.js` | `blockHtml` réécrit (onglets, catégories, inactifs) ; clic et clavier des onglets. `blockModel` et les calculs sont inchangés. |
| `public/js/main.js` | la pastille transmet son onglet |
| `public/css/style.css` | onglets collants, sections repliées ≥ 44 px |
| `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` | 8 textes FR/EN/NL/ES + italien |
| `test/block-trace-133.test.js`, `test/e2e/block-detail-133.e2e.js` | 3 tests ajoutés ; parcours étendu au compte riche |
| `server/content/changelog/2026-12-26-detail-du-bloc-compact.json` | annonce joueur |

## 3. SHA et procédure de test

`develop` = `main` = production = **`75f5ae4`** (code : `57b1961` sur la branche).

`DB_FILE=test-174.sqlite PORT=3101 node server/index.js`, puis
`DIG_E2E_BASE=http://127.0.0.1:3101 NODE_PATH=<playwright-core> node test/e2e/block-detail-133.e2e.js` → attendu 147/147.

## 4. Vérifications

- **Tests locaux** : `validate.js`, profil **STANDARD**, 114/272 fichiers, **955/955 verts** en 5 min 25 s (arbre `d47cb8c80921`).
  Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : `develop` **success**, Verdict (STANDARD), suite complète 4/4 parts
  (https://github.com/ReC82/Dig/actions/runs/51905528487) ; `main` **success** (https://github.com/ReC82/Dig/actions/runs/51905946167) ;
  branche **success** (https://github.com/ReC82/Dig/actions/runs/51905524650).
- **Version servie** : `1.0.0+75f5ae4` sur les deux domaines.
- **Navigateur** (Chromium headless, serveur de test) : **147/147** sur PC 1280, 390 et 320 en FR, et 390 en EN/NL/ES.
  Couvre : bon onglet à l'ouverture, valeurs = moteur, crédit réel d'un bloc cassé = crédit affiché au centime, boost qui expire
  fiche ouverte, section dépliée conservée pendant l'actualisation, aucune requête réseau, 48 souvenirs atteignables,
  onglets toujours visibles, flèches du clavier, aucun débordement, cibles ≥ 44 px.
- **Non vérifié** : téléphone réel, lecteur d'écran, affichage italien en navigateur (textes contrôlés par l'outil seulement).
- **Données des joueurs** : aucune migration, aucun calcul, bonus, prix ou classement modifié.

## 5. Déploiement

- `scripts/deploy.sh` : `acba6ca` → **`75f5ae4`**, « en service, santé et version vérifiées ».
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-065651-pre-deploy-75f5ae4.sqlite`.
- Avant : démarrage sur une copie de la base, empreintes des 6 tables joueurs identiques, copie supprimée.
- Après : 200 sur les deux domaines, `quick_check` ok, aucun message d'erreur au journal, empreintes identiques à la sauvegarde ;
  visite invitée en production à 390 et 1280 px sans miner : chaque pastille ouvre son onglet, aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep acba6ca` puis `sudo systemctl restart dig` (aucune donnée à restaurer).

**Test à faire par le propriétaire (téléphone, 2 min)**

1. Dig → toucher les dégâts sous le bloc : onglet **Pioche** ouvert, total identique à la pastille.
2. Déplier « Souvenirs » : tes souvenirs par mois ; faire défiler : les deux totaux restent en haut.
3. Toucher **Pièces**, déplier « Multiplicateurs » : sac, reliques, boost et bonus du jour.
4. Déplier « N bonus pas appliqués ici » : chaque bonus donne sa raison.
5. Fermer, toucher les pièces : la fiche s'ouvre directement sur **Pièces**. Casser le bloc : le solde monte du crédit final.

## 6. Recette UX

Tenus : essentiel visible sans défiler (totaux, base), pas de long texte par défaut, densité mobile, contraste, cibles ≥ 44 px,
captures 320/390/PC relues, clavier et retour (✕, Échap, bouton Retour #196 : la fiche se ferme et le bloc est toujours là).
U13 : aucun nouvel objet de jeu, donc aucune image ; images publiées des souvenirs conservées. U14 : pas d'animation, l'écran est
une consultation. À 320 px, la fiche dépasse encore d'environ un demi-écran.

**API IA** : aucun appel IA. **Changelog joueur** : `2026-12-26-detail-du-bloc-compact` (amélioration mineure, tous).
**Bientôt** : aucune annonce, livré directement. **Drapeaux** : aucun changé.

## 7. Choix techniques faits seul

- Livré avant #195, avec les pastilles actuelles comme accès, pour ne rien bloquer. Le futur bouton « Bonus » n'aura qu'à
  appeler `HudSheets.open('block', bouton)` (ou `'dmg'` / `'coins'` en 3e argument).
- Pas d'onglet « Autres » : charges et Auto-Dig tiennent dans Pioche, aucune autre catégorie n'existe.
- L'icône de l'onglet dégâts est la pioche, comme demandé dans #195 ; la pastille ⚔️ sous le bloc reste à changer dans #195.
- Le parcours navigateur accepte aussi le « headless shell », seul Chromium présent sur la machine depuis le 25/12.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Reste à faire

Recette du propriétaire. Accès unique « Bonus » et HUD compact : #195. Filtres par matériau et jour : #176.

## 10. Nettoyage de fin de ticket (#138)

**Nettoyage fin de ticket #174** : 3 élément(s) supprimé(s) (221.9 Mo) · libre 22.70 Go → 22.91 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-174-SCQAbY (4.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-174/server/data/test-174.sqlite (6.1 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-75f5ae4 (211.4 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-174 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est supprimé après l'intégration de ce rapport.
