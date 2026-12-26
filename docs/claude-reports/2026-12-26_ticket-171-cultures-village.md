# Ticket #171 — Cultures du village : graines, plantation sur parcelle et récolte

- Ticket : #171 « [P2][Village] Cultures — graines rares, plantation sur parcelles et récolte » — https://github.com/ReC82/Dig/issues/171
- Session DIGORCH du 26/12/2026.

## 1. État réel

**Déployé en production `8e98841` le 26/12/2026 à 05:58** (Bruxelles), **en recette privée pour le compte `lody` seul**. Les
autres joueurs ne voient rien de nouveau dans le village, sauf l'annonce « Bientôt ». Le passage au mode public est bloqué dans le
code jusqu'à la validation de la boucle graines – eau – cultures, comme demandé.

## 2. Résultat

### Plantes proposées (valeurs réglables dans le panel)

| Plante | Graine (rare) | Pousse réelle | En recette (×60) | Eau | Récolte |
|---|---|---|---|---|---|
| 🌾 Blé | `graine_ble` | 4 h | 4 min | 1 seau | 3–5 Blé (`ble`) |
| Roncier | `graine_roncier` (#170) | 12 h | 12 min | 2 seaux | 3–6 Baies (`baies`) |
| Lampiole, plante originale de DIG!, fleur lumineuse | `graine_lampiole` | 24 h | 24 min | 3 seaux | 1–2 Fleurs de lampiole (`lampiole`) |

Kit de recette : 3 graines de blé, 2 de roncier, 2 de lampiole et 15 seaux d'eau.

### Convention de parcelle

- Une graine occupe **une parcelle entière (4×4 cases)**, une seule culture à la fois.
- La parcelle doit être à toi et **sans aucun bâtiment**, même s'il n'en couvre qu'une partie.
- Tant que la culture est là, on ne peut ni y construire ni y déplacer un bâtiment. Après la récolte, la parcelle est libre.
- Aucun terrain agricole à acheter.

### Règles

- États : parcelle vide → semée (attend l'eau) → pousse → mûre. L'heure du serveur fait foi, jeu fermé compris.
- L'eau se verse seau par seau. S'il en manque, la pousse **se met en pause** ; la plante ne meurt jamais.
- Une récolte mûre attend sans limite de temps. Déterrer avant la récolte rend la graine et l'eau versée.
- Durée, eau et rendement sont figés à la plantation : changer un réglage ne touche pas les cultures en cours.
- Graines, eau et récoltes restent dans un **stock de test**, jamais dans l'inventaire réel. Ni vente, ni consommation, ni expérience,
  ni classement.

### Contrats pour la suite

- **#172 (puits)** : l'eau est l'objet `seau_eau` ; il suffit au puits d'en produire.
- **#188 (aventures)** : le catalogue est commun avec #170 (`server/creatureForage.js`). Les graines de blé et de lampiole
  n'ont pas encore de lieu d'origine. La graine de roncier vient de la Lisière des bois.
- Une graine rapportée par l'Opalisse de recette entre aussi dans ce stock de test, si son propriétaire a accès aux cultures.

### Fichiers

`server/crops.js` (moteur), `public/js/villageGrid.js` (règles communes serveur et navigateur), `server/village.js`,
`server/villageRoutes.js`, `public/js/village.js`, `public/admin/crops-admin.js`, `server/previews.js`.

## 3. Procédure de test (propriétaire, environ 10 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → 🌱 Cultures : le stock de recette s'affiche.
2. Toucher la parcelle libre (la seule sans bâtiment ; déplacer un bâtiment en libère d'autres) → Graine de blé → Planter → confirmer.
   Attendu : sillons semés, « Arrose pour lancer la pousse », une graine en moins.
3. Arroser → décompte d'environ 4 min. Fermer le jeu, revenir : le décompte a continué.
4. Quand c'est mûr (badge 🧺) → Récolter : animation, 3 à 5 blés ajoutés au stock de recette, parcelle de nouveau libre.
5. Planter une lampiole avec un seul seau : après 8 min, elle passe « en pause : il manque de l'eau ». Arroser : elle reprend.
6. Essayer « Déterrer » : graine et eau reviennent.
7. Vérifier que Collection → 🎒 Inventaire n'a pas changé.
8. Panel → 🏡 Mon village → 🌱 Cultures : durées, eau, rendements, accélération, « Donner un kit de recette ».

## 4. Vérifications

- **Tests locaux** : `validate.js`, profil CRITIQUE, 271/271 fichiers, **2049/2049 verts** en 13 min 53 s (arbre `05d01a8ac458`, commit `1cd45f5`).
  Preuve réutilisée pour develop (même arbre). Un premier passage avait donné 2048/2049 : la sous-rubrique « Cultures » manquait dans
  `docs/admin-navigation.md` ; corrigé, puis suite complète rejouée.
- **GitHub Actions** : success pour la [branche `1cd45f5`](https://github.com/ReC82/Dig/actions/runs/51898200215), pour
  [develop `8e98841`](https://github.com/ReC82/Dig/actions/runs/51899626792) et pour
  [main `8e98841`](https://github.com/ReC82/Dig/actions/runs/51899847463).
- **Version servie** : `1.0.0+8e98841` sur dig.lodygames.com et dig.lodylands.com (200).
- `test/crops-171.test.js` (13 tests) : persistance, occupation, deux appareils, échec sans perte, double envoi, récolte unique, absence et heure
  du serveur, bâtiments et saisons préservés, accès refusé aux autres comptes, inventaire réel inchangé.
- Parcours Chromium `test/e2e/crops-171.e2e.js` : **42/42** (320 / 390 / PC, FR/EN/NL/ES, panel).
- **Non fait** : essai sur téléphone réel ; pousse de 4 à 24 h en temps réel (l'horloge est avancée dans la base de test).
- Limite : le village n'est traduit qu'en FR/EN/NL/ES (déjà le cas avant ce ticket).

**Données des joueurs** : deux tables ajoutées (`crop_settings`, `village_crops`), aucune colonne ni donnée existante modifiée.

## 5. Déploiement

- SHA `8e98841` (avant : `5dbd2bc`). Sauvegarde vérifiée : `dig-20261226-055814-pre-deploy-8e98841.sqlite`.
- Copie de la base de production : démarrage correct, 3 décisions #171 appliquées, `quick_check` ok ; copie supprimée.
- Production : empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, des villages et des
  Diglings identiques à la sauvegarde ; `quick_check` ok ; journal sans erreur ; kit de recette présent sur le compte `lody`.

- **Retour arrière** : panel → drapeau `crops` sur OFF (cultures et stock conservés, parcelles de nouveau constructibles). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep 5dbd2bc` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `crops` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js` (demande écrite du ticket).
  Audit : 1 → 2 lignes
  restreintes, 0 à examiner.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `cultures-village` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- Parcelle entière plutôt que cases : lisible au doigt à 320 px, et rien à redessiner pour les bâtiments.
- Manque d'eau = pause, jamais de perte, pour respecter « pas d'expiration punitive ».
- Accélération ×60 en recette, réglable, pour éviter 24 h d'attente.
- Eau simulée sous forme de seaux, remplaçable par le puits de #172 sans changer le moteur.

## 7. Décisions demandées au propriétaire

1. **Les trois plantes et leur barème** conviennent-ils ? Recommandation : oui ; tout se règle dans le panel.
2. **Une récolte peut-elle parfois rendre une graine ?** Aujourd'hui non. Recommandation : décider avec #188, quand on connaîtra
   la fréquence réelle des graines.

L'ouverture publique attend ta recette et le puits (#172).

## 8. Reste à faire

- Puits et eau réelle (#172), sources de graines (#188), rendu du terrain (#173), recettes utilisant les récoltes.
- La graine de roseau (#170) peut être stockée mais n'a pas encore de culture.
- Visuel de la lampiole mûre : le sillon du premier plan est vide, malgré le second et dernier essai autorisé. File graphique.

## API IA

13 appels image, une image par appel, tous réussis : 8 pour les stades de culture (`gpt-image-2.5-sunburst`, ≈ 0,65 USD, dont un
second essai pour la lampiole mûre) et 5 icônes d'objets (≈ 0,41 USD), soit **≈ 1,06 USD**. Aucun appel texte, aucun refus
« insufficient_quota ». `ai-usage.js` : décembre 24,05 USD. Provenance dans `art/village/v1/` et `art/creatures/exploration/`.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action principale visible, textes courts, règles derrière ⓘ, aucun débordement, visuels IA dans
le style Dig pour chaque stade et objet (U13), animation de récolte jouée une seule fois et mouvement réduit respecté (U14).
Non tenu : à 320 px, le bouton « Planter » de la vue Cultures touche le bas de l'écran quand le stock occupe deux lignes ; il faut
faire défiler un peu.

## Nettoyage

Bilan `end-ticket 171 --apply --remove-worktree` : 3 éléments supprimés (256,6 Mo : dossier de session 38,1 Mo, base de test 6,1 Mo,
worktree du ticket 212,5 Mo), 0 conservé, **0 échec**. Copie de la base de production et worktree de release supprimés avant.
