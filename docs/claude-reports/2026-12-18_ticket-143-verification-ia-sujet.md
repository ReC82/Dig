# Ticket #143 — [P1][BUG] Atelier d'icônes — corriger la vérification IA du sujet

Lien : https://github.com/ReC82/Dig/issues/143 · Branche : `fix/143-verification-ia-sujet`

## 18/12/2026 — session DIGORCH

### 1. État réel

**Déployé en production (SHA `f8d53e6`) — en attente de recette.** Classement : **Après lancement** (outil admin,
aucun impact joueur), priorité P1/P0 du propriétaire respectée (déployé le jour même).

### 2. Diagnostic (erreur exacte, sans appel payant)

- Journal de production (`icon_studio_events`, `block_ai_calls`, lecture seule) : **36 contrôles du sujet en
  échec** depuis le 17/12, tous avec la même erreur :
  `OpenAI 404 invalid_request_error model_not_found : The model `gpt-5-mini` has been deprecated`.
  Dernier contrôle réussi : 07/12 13:28 (80 réussites avec `gpt-5-mini-2025-08-07` avant l'arrêt).
- Documentation OpenAI (page Deprecations, lue le 18/12) : `gpt-5-mini` et `gpt-5-mini-2025-08-07`
  **arrêtés le 11/12/2026** (annonce du 11/06/2026), remplaçant listé `gpt-6.1-terra`.
- Le retrait allégué est donc **confirmé**. L'image était bien générée (et facturée), seul le contrôle échouait.
- Disponibilité des modèles pour la clé Dig vérifiée par un appel **gratuit** de métadonnées
  (`GET /v1/models/<id>`, aucune génération, clé jamais affichée) : `gpt-6-luna` et `gpt-6.1-terra` présents.
  À noter : `GET /v1/models/gpt-5-mini` répond encore 200 alors que la génération répond 404 — ce point de
  terminaison ne prouve donc pas qu'un modèle est utilisable, il n'a pas été retenu comme diagnostic automatique.
- **Autres usages concernés** : le même modèle par défaut servait à TOUS les appels texte du panel
  (création de blocs, badges, collections, actualités) et à l'outil de traduction `tools/i18n/translate.js`.
  Ils étaient tous cassés de la même façon depuis le 11/12 ; ils sont tous corrigés par ce ticket.

### 3. Correction

- **Nouveau module partagé** `tools/icons/text-model.js` : modèle texte par défaut, tarifs connus, modèles
  arrêtés, message d'erreur explicite. Utilisé par `server/blockAi.js` (tout le panel, dont le contrôle du
  sujet) et par `tools/i18n/translate.js`.
- **Modèle par défaut : `gpt-6-luna`** (Chat Completions, entrée image, sorties structurées `json_schema`) —
  0,10 $ / 0,50 $ par million de jetons, soit **moins cher** que `gpt-5-mini` (0,25 $ / 2 $). Un contrôle de
  sujet coûte de l'ordre de 0,0002 à 0,0005 USD. Le remplaçant officiel `gpt-6.1-terra` (1 $ / 5 $, 4 à 10× plus
  cher) n'a pas été retenu par défaut pour préserver le budget ; il reste sélectionnable.
- **Modèle configurable** : `DIG_TEXT_MODEL` dans `~/.config/dig/openai.env` (inchangé, non modifié par la
  session) ; tarifs `DIG_TEXT_PRICE_INPUT_PER_M` / `…_OUTPUT_PER_M` prioritaires ; modèle inconnu sans tarif =
  tarif prudent (1 $ / 5 $) pour ne jamais sous-estimer la dépense.
- **Erreurs explicites, aucune validation silencieuse** :
  - modèle arrêté connu (`gpt-5-mini`…) configuré → refus **avant** tout appel (aucune requête, aucune dépense)
    avec la marche à suivre ; signalé aussi dans la ligne « API IA » du panel (🧱 Blocs) ;
  - `404 model_not_found` → message « modèle texte « X » indisponible (retiré ou inaccessible à cette clé) »
    + consigne `DIG_TEXT_MODEL` (clé toujours masquée) ;
  - Atelier, fiche d'une image : un contrôle en échec affiche maintenant un avertissement orange **avec la
    cause** (avant : « indisponible, vérifiez-la vous-même » sans raison) ;
  - Atelier, « Générer toute la collection » : un objet dont le contrôle a échoué est **« ⚠ Non contrôlée »**
    avec la cause (avant : « ✓ À examiner », comme une image contrôlée — validation silencieuse corrigée) ;
  - marque ⚠ dans la liste des propositions pour une image non contrôlée.
- **Relance du contrôle** : bouton « 🔁 Relancer le contrôle du sujet » (ou « 🔍 Contrôler le sujet » pour une
  image jamais contrôlée) dans la fiche, route `POST /api/admin/icons/targets/:key/recheck` (admin, limitée).
  Un seul appel texte par clic, explicite ; mêmes garde-fous (une action à la fois, plafond s'il est actif).
  Le nouveau verdict remplace l'erreur. Les 36 images en échec peuvent ainsi être contrôlées sans les refaire.

Fichiers : `tools/icons/text-model.js` (nouveau), `server/blockAi.js`, `server/iconStudio.js`,
`server/index.js`, `public/admin/admin.js`, `tools/i18n/translate.js`, `test/ai-text-model-143.test.js` (nouveau).

### 4. Tests

- `test/ai-text-model-143.test.js` (7 tests, `fetch` simulé, clé factice, aucun réseau) : défaut et tarifs,
  modèle configurable, tarif prudent, refus avant appel d'un modèle arrêté, 404 `model_not_found` explicite et
  journalisé sans la clé, bon modèle envoyé et coût calculé, Atelier « unchecked » + relance qui remplace le
  verdict, panel (état, cause, bouton, route).
- Suite complète `npm test` : **1643/1643** sur la branche, puis **1643/1643** sur la release `f8d53e6` lancée sans fichier de clé IA (`HOME` temporaire).
- **Non vérifié** : un vrai appel `gpt-6-luna` (payant, non autorisé par le ticket). Le premier contrôle réel
  sera celui de la prochaine image générée ou de la première relance par le propriétaire ; en cas de refus
  d'OpenAI, l'erreur exacte s'affiche désormais dans la fiche.

### 5. Données des joueurs

Aucune migration, aucune table ni donnée joueur touchée. Les événements de contrôle en échec existants sont
conservés (historique) ; une relance ajoute un nouvel événement.

### 6. Choix techniques faits seul

- `gpt-6-luna` plutôt que `gpt-6.1-terra` : demande « compatible et économique » du ticket ; capacités identiques
  pour notre usage (vision basse résolution + JSON strict).
- Pas de diagnostic automatique par `GET /v1/models` : constaté non fiable (répond 200 pour un modèle arrêté).
- Pas de nouvelle variable distincte pour le contrôle : `DIG_TEXT_MODEL` suffit et couvre tous les usages.

### 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 8. Changelog joueur / Bientôt

Changement purement admin (Atelier d'icônes, outils internes) : pas d'entrée de changelog joueur
(`Changelog-joueur: aucun (outil admin uniquement)` dans le commit), pas d'annonce Bientôt. Aucun drapeau touché.

### 9. Déploiement

- SHA sur `develop` : `f8d53e6` (merge de `4d4f3e5`, arbre identique à la branche testée).
- Tests locaux : 1643/1643 (branche) et 1643/1643 (release, sans clé IA).
- GitHub Actions : `develop` `f8d53e6` → **success** — https://github.com/ReC82/Dig/actions/runs/50250071596
- Copie de la base de production : démarrage `NODE_ENV=production` port 3122, `/health` ok, `/api/version` = `1.0.0+f8d53e6`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ; copie supprimée.
- `main` avancé `d6cb0ef → f8d53e6` (avance rapide) ; `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261218-085445-pre-deploy-f8d53e6.sqlite`, santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+f8d53e6` ; journal sans
  erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; route de relance → 401 sans clé admin.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep d6cb0ef` + redémarrage (aucune migration à défaire).

### 10. Test fonctionnel à faire par le propriétaire

1. Panel → 🎨 Atelier d'icônes → ouvrir un objet dont la dernière image affiche « Contrôle … indisponible »
   (ex. un objet de « Novembre déterre l'Histoire » ou `lanterne_conteur`).
   Attendu : avertissement orange « ⚠ Contrôle automatique du sujet NON effectué … » avec la cause (gpt-5-mini).
2. Cliquer « 🔁 Relancer le contrôle du sujet » (un appel texte ≈ 0,0005 USD, aucune image).
   Attendu après quelques secondes : « ✓ Contrôle automatique : l'image montre « … » » ou l'avertissement
   « l'image semble montrer … » — plus d'erreur `model_not_found`.
3. Facultatif : générer une nouvelle image d'objet ; le contrôle s'exécute seul avec `gpt-6-luna`.
4. Panel → 🧱 Blocs → ligne « API IA » : `texte gpt-6-luna`, sans avertissement.
Si OpenAI refusait `gpt-6-luna`, la fiche afficherait l'erreur exacte (pas de validation silencieuse) : la
corriger dans ce ticket (`DIG_TEXT_MODEL=gpt-6.1-terra` dans `~/.config/dig/openai.env` est l'alternative).

### 11. Restes à faire

Aucun dans le périmètre. Suggestion hors ticket : relancer le contrôle des 36 images en échec du 17/12
(clic par image, à la discrétion du propriétaire — non fait automatiquement pour ne rien dépenser sans accord).
