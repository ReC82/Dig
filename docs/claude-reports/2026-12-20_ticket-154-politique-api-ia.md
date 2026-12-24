# Rapport — #154 Politique permanente : API IA autorisées par défaut dans les crédits disponibles

- Ticket : #154 « [P1] Politique permanente — API IA autorisées par défaut dans les crédits disponibles » —
  https://github.com/ReC82/Dig/issues/154
- Session DIGORCH du 20/12/2026. Décision du propriétaire prise en compte : description du ticket (19/12 13:14 UTC) ;
  aucun commentaire. Lien : commentaire #136 du 19/12 13:14 (GO image Forge + renvoi vers #154).

## 1. État réel

**Déployé en production (SHA `457f4bf`) — en attente de lecture du propriétaire** — rien de visible pour les joueurs (outillage et documentation internes).

## 2. Résultat et changements

**Règle permanente inscrite** dans `CLAUDE.md` (nouvelle section « API IA autorisées par défaut dans les crédits
disponibles », lue par chaque session Claude/DIGORCH) et détaillée dans **`docs/AI-API-POLICY.md`** :

- usage des API IA **autorisé par défaut** pour toute tâche approuvée, assets graphiques compris, **sauf interdiction
  explicite** du propriétaire (qui prime) ; pas de validation humaine intermédiaire sauf demande ; publication joueurs
  selon #139 ; P0/urgences d'abord ;
- **dans les crédits disponibles seulement** : jamais d'achat de crédit, de recharge automatique, de changement
  d'abonnement, de dépassement, d'autre clé/fournisseur pour contourner un épuisement ;
- procédure : une image par appel, contrôle qualité, **au plus 2 essais par asset**, pas d'essai automatique après un
  4xx ni après `insufficient_quota`, journal commun + journal du lot, section « API IA » dans chaque rapport ;
- épuisement : signaler et **continuer la tâche sans API**.

**Vérification des fournisseurs réels (20/12)** — sans lire aucune clé :

| | OpenAI | Claude |
|---|---|---|
| Nature | crédit API **prépayé** (clé propre à Dig dans un fichier référencé par `openai.env`) | **abonnement Claude Max** (palier « max 5x », ≈ 100 USD/mois, facturé par l'abonnement mobile) des sessions Claude Code — **pas un crédit API** |
| Clé API sur la machine | oui (jamais lue par la session) | **aucune** (`ANTHROPIC_API_KEY` absente) |
| Capacités utiles | images (`gpt-image-2.5-flare` / `-sunburst`), texte `gpt-6-luna` | texte, code, analyse ; **pas d'image** |
| Arrêt garanti ? | oui à solde nul (429 `insufficient_quota`, non facturé) **sauf recharge automatique** — état non lisible depuis la machine | oui : « extra usage » **désactivé** sur le compte → arrêt à la limite, pas de dépassement |
| Interchangeables | **non** | |

**Garde-fou local** (le fournisseur ne garantit pas l'arrêt si une recharge automatique était active) :

- `tools/icons/ai-budget.js` (nouveau) : **garde-fou mensuel** de tout Dig sur le journal commun (panel compris), mois
  civil UTC, `DIG_AI_MONTHLY_GUARD_USD` lu dans `openai.env` du propriétaire, **20 USD par défaut** ; l'environnement
  peut seulement l'**abaisser**. **Arrêt sur crédits épuisés** : après un refus `insufficient_quota` non suivi d'un
  succès, aucun appel pendant 6 h, puis un seul essai.
- Branché dans `checkBudget` (`tools/icons/openai-images.js`) → s'applique à `tools/icons`, `tools/village`,
  `tools/monuments`, `tools/news` ; et à `tools/i18n` (traductions). `callImages` marque `err.quotaExhausted`.
- `tools/icons/generate.js` : plafond **par lot** (`icons-<matériau>.jsonl`) au lieu du cumul global — le cumul global
  de #22 (3 USD) était dépassé depuis octobre (19,21 USD au 20/12), ce qui bloquait cet outil et les traductions IA et
  poussait les sessions à créer un journal par lot.
- `tools/icons/ai-usage.js` (nouveau) : bilan du journal pour les rapports.

Bilan au 20/12 (`node tools/icons/ai-usage.js`, estimations) :

```
API IA de Dig — 2026-12 : 10.73 USD estimés / garde-fou 20 USD (reste 9.27 USD)
Crédits : aucun refus « insufficient_quota » en cours
- 2026-10 : 32 appels (4 échecs), 2.11 USD
- 2026-11 : 133 appels (0 échecs), 6.37 USD
- 2026-12 : 215 appels (37 échecs), 10.73 USD
    sources : admin-icons 187× 8.57 · village-149 7× 0.55 · news-121 6× 0.41 · monuments-132 15× 1.20
```

Les 37 échecs de décembre sont l'arrêt de `gpt-5-mini` (#143, 17/12) et un refus de modération (#121) : aucun
épuisement de crédits n'a jamais été journalisé.

**Harmonisation** (tableau complet : `docs/AI-API-POLICY.md` §5) :
- `CLAUDE.md` #139 : « dépenses d'API (images IA) » **retiré** des exceptions (renvoi vers #154) ;
- `docs/ICONS.md` : budget décrit selon #154, et correction d'une ligne périmée (le panel n'applique plus le plafond
  d'`openai.env` depuis le 03/11) ; `docs/I18N.md` ; `docs/EVENEMENTS-CALENDRIER-IA-2027.md` (question de budget levée,
  GO d'étendue toujours attendu) ;
- panel admin (`server/aiSpendCap.js`) : **inchangé** (plafond désactivé par défaut, décision du 03/11) ;
- interdictions explicites dans un ticket (« aucun coût IA »…) : **priment** dans leur ticket ;
- consigne DIGORCH `/opt/dig-orch/session_prompt.md` (root, hors dépôt) : **non modifiée** ; texte de remplacement
  proposé dans `docs/AI-API-POLICY.md` §6 (CLAUDE.md suffit, il est chargé par chaque session et prime).

Fichiers : `CLAUDE.md`, `docs/AI-API-POLICY.md` (nouveau), `docs/ICONS.md`, `docs/I18N.md`,
`docs/EVENEMENTS-CALENDRIER-IA-2027.md`, `tools/icons/ai-budget.js` (nouveau), `tools/icons/ai-usage.js` (nouveau),
`tools/icons/openai-images.js`, `tools/icons/generate.js`, `tools/i18n/translate.js`,
`test/ai-api-policy-154.test.js` (nouveau, 6 tests), `test/icons.test.js`, `test/i18n-languages.test.js`.

## 3. SHA, branche, procédure de test

- Branche `docs/154-politique-api-ia` (commits `338a0dd`, `c16b451`) ; **develop `457f4bf`**.
- `node --test test/ai-api-policy-154.test.js` : garde-fou mensuel (mois UTC, refus), valeur du propriétaire non
  relevable par l'environnement, pause/essai/levée après `insufficient_quota`, marquage d'erreur sans la clé, bilan,
  présence de la règle dans CLAUDE.md et la doc.
- `node tools/icons/ai-usage.js` → bilan ci-dessus ; `node tools/icons/generate.js pierre --count 1 --dry-run` →
  « lot 0.00/3 USD, mois 10.73/20 USD », aucun appel.

## 4. Vérifications

- **Tests locaux** : `npm test` complet sur le SHA exact `457f4bf` (worktree de release, `npm ci`) : **1779/1779**.
  Sur la branche : sans fichier de clé IA (`HOME=$(mktemp -d) npm test`) **0 échec** ; avec clé, 1 échec au premier
  passage — garde-fou #128 (le nouveau test créait son dossier temporaire sans `makeTmpDir`), corrigé (`c16b451`).
- **GitHub Actions** : branche `338a0dd` failure (même garde-fou #128, remplacé) → `c16b451` success
  (https://github.com/ReC82/Dig/actions/runs/50589518944) ; **develop `457f4bf` success**
  (https://github.com/ReC82/Dig/actions/runs/50591957828) ; **main `457f4bf` success**
  (https://github.com/ReC82/Dig/actions/runs/50591999669).
- **Version servie** : `/api/version` = `1.0.0+457f4bf` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- `node scripts/check-player-changelog.js` : 77 entrées valides (aucune ajoutée : rien de visible).
- Changelog joueur : **aucun** (outillage et documentation internes) — ligne `Changelog-joueur: aucun (…)` dans les commits.
- Onglet Bientôt : **aucune annonce** (politique interne, rien d'annonçable aux joueurs).
- Drapeaux : aucun drapeau touché (`beta-flags-audit` non nécessaire).
- Recette UX : sans objet (aucun écran modifié).

Aucun appel API réel pendant ce ticket (aucune dépense). Aucune donnée de joueur touchée ; aucune migration ; le
serveur de jeu ne change pas de comportement (le module client est chargé par le panel mais `checkBudget` n'y est
pas utilisé).

## 5. Déploiement

- SHA déployé : **`457f4bf`** (précédent `e4f9fd4`), le 20/12/2026 à 07:36 (Bruxelles), par `scripts/deploy.sh` de la
  release ; `npm ci` non nécessaire (lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261220-073632-pre-deploy-457f4bf.sqlite`.
- Copie de la base de production démarrée avec la release (port 3122) : `/health` ok, `/api/version` = `457f4bf`,
  empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  **identiques** avant/après ; copie supprimée.
- Après déploiement : les deux domaines 200 + bonne version ; journal `dig` sans erreur ; `quick_check` = ok ;
  empreintes de la base en service **identiques** à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep e4f9fd4` + `sudo systemctl restart dig` (aucune migration).

**Test fonctionnel pour le propriétaire** : rien à tester en jeu. À vérifier : (1) lire la section « API IA autorisées
par défaut » de `CLAUDE.md` et `docs/AI-API-POLICY.md` ; (2) dans le tableau de bord OpenAI, confirmer que la
**recharge automatique est désactivée** (seul point non vérifiable depuis la machine) ; (3) facultatif : recopier le
texte du §6 dans la consigne DIGORCH.

Classement : **Après lancement** (gouvernance ; ne bloque pas le MVP public).

## 6. API IA (ce ticket)

Aucun appel IA (aucune image, aucun texte).

## 7. Choix techniques faits seul

- **Garde-fou mensuel de 20 USD** par défaut (sous une recharge de ~20 EUR) : il ne sert qu'à arrêter une dépense
  anormale si une recharge automatique était active ; décembre est à 10,73 USD. Réglable par le propriétaire seul
  (`DIG_AI_MONTHLY_GUARD_USD` dans `openai.env`, que la session n'a pas modifié).
- **Pause de 6 h** après `insufficient_quota` puis un essai : un refus pour crédit épuisé n'est pas facturé, et la
  recharge manuelle du propriétaire est ainsi détectée sans intervention.
- **Panel non modifié** : décision explicite du 03/11 (« pas de plafond »), outil du propriétaire ; ses dépenses
  comptent seulement dans le garde-fou des outils des sessions.
- `DIG_IMAGE_BUDGET_USD` gardé tel quel mais **appliqué par lot**, conformément à la pratique de #121/#132/#149.

## 8. Décisions demandées au propriétaire

1. **Recharge automatique OpenAI** : confirmes-tu qu'elle est désactivée ? (recommandé : oui, la garder désactivée —
   c'est la seule garantie d'arrêt du fournisseur ; le garde-fou local reste en plus).
2. **Garde-fou mensuel** : 20 USD/mois te convient-il ? (options : 20 USD recommandé ; autre valeur → ajoute
   `DIG_AI_MONTHLY_GUARD_USD=<montant>` dans `~/.config/dig/openai.env`, ou demande-le dans le ticket).

## 9. Reste à faire

- (Facultatif, hors session, root) recopier le §6 dans `/opt/dig-orch/session_prompt.md`.
- Le GO image de la Forge (#136) relève du ticket #136 (fait par sa session le 20/12, 2 appels).

## 10. Nettoyage fin de ticket

`node scripts/storage-hygiene.js end-ticket 154 --apply --remove-worktree` après intégration du rapport : worktree de
release `release-457f4bf` (170 Mo) et worktree du ticket supprimés ; branche `docs/154-politique-api-ia` conservée.
Fichiers temporaires de la session (`/tmp/claude-1000/t154-*`, empreintes) supprimés. Bilan exact : copie du rapport
dans `~/.local/state/dig-orch/reports/`.

---

## Reprise du 21/12/2026 — autorisation générale images du propriétaire

**Déclencheur** : commentaire du propriétaire du 21/12 11:24 UTC
(https://github.com/ReC82/Dig/issues/154#issuecomment-7910447083) : API de génération d'images autorisée sur **tous
les tickets Dig** précédents, actuels et futurs lorsque nécessaire, **sans GO par image** ; crédits disponibles, une
image par appel, réutiliser les assets pertinents, journaliser coût/modèle, ni nouvel abonnement ni recharge
automatique ; **remplace les anciennes restrictions d'API image des tickets** ; **ne vaut pas GO de gameplay non validé**.

**État réel** : voir la fin de cette section (déploiement).

**Changements** (documentation interne, rien de visible en jeu) :
- `CLAUDE.md` (section #154) : nouvelle puce « Images : autorisation générale du 21/12/2026 » — tous tickets, sans GO
  par image, remplace les restrictions image écrites avant le 21/12 (« aucun coût IA », « réutiliser les assets
  provisoires »…), réutilisation d'abord, pas un GO de gameplay ; une interdiction écrite **après** le 21/12 prime.
- `docs/AI-API-POLICY.md` : sous-section §1 « Autorisation générale images du 21/12/2026 » (lien vers le commentaire) ;
  §5 Harmonisation : les interdictions image de #136 & co sont **levées** pour les images.
- `test/ai-api-policy-154.test.js` : présence de la règle (CLAUDE.md + doc).

**Choix fait seul** : « remplace les anciennes restrictions » est lu comme portant sur les restrictions **antérieures**
au 21/12 ; une interdiction explicite écrite ensuite dans un ticket reste prioritaire (cohérent avec « sauf
interdiction explicite » du 19/12). La recharge automatique reste interdite (réponse implicite à la question 1).

**Tests** : branche (arbre identique au merge `2cfc8ae`) `npm test` 1796/1796 ; release `2cfc8ae` : voir déploiement.
Copie de la base de production démarrée sur la release : `/health` ok, `/api/version` = `1.0.0+2cfc8ae`, empreintes
`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après.

**API IA** : aucun appel IA.

**Changelog joueur / Bientôt** : aucune entrée (règle interne des sessions) ; aucune annonce Bientôt concernée.

**Décisions demandées au propriétaire** :
1. Le garde-fou mensuel local de 20 USD te convient-il ? (recommandé : oui ; sinon
   `DIG_AI_MONTHLY_GUARD_USD=<montant>` dans `~/.config/dig/openai.env`, réglé par toi seul.)

**Hors dépôt (rappel)** : la consigne DIGORCH (`/opt/dig-orch/session_prompt.md`, root) contient toujours « générer
des images payantes hors du cadre #22 » ; `CLAUDE.md` prévaut pour les sessions, mais l'alignement (texte proposé §6 de
`docs/AI-API-POLICY.md`) reste à faire par le propriétaire.

**Déploiement du 21/12** : **Déployé en production (SHA `2cfc8ae`) — en attente de lecture du propriétaire**.
Release `2cfc8ae` : `npm ci` + `npm test` 1796/1796 ; GitHub Actions develop `2cfc8ae` **success**
(https://github.com/ReC82/Dig/actions/runs/50799664684) ; `main` avancé en avance rapide `2c7436d → 2cfc8ae` ;
`deploy.sh` (script de la release) : sauvegarde vérifiée `dig-20261221-133902-pre-deploy-2cfc8ae.sqlite`, santé et
version OK. Après : les 2 domaines → 200 et `/api/version` = `1.0.0+2cfc8ae` ; journal sans erreur ; `quick_check` ok ;
empreintes des 6 tables joueurs identiques à la sauvegarde pré-déploiement. Retour arrière : `git reset --keep 2c7436d`
+ redémarrage (aucune migration). Test en jeu : aucun (rien de visible) — lecture de la section #154 de `CLAUDE.md`.
Classement : **Après lancement** (outillage interne).

---

## Session du 21/12/2026 (soir) — GO du propriétaire : garde-fou mensuel de 20 USD retiré

Ticket : #154 — [P1] Politique permanente — API IA autorisées par défaut dans les crédits disponibles
(https://github.com/ReC82/Dig/issues/154). Commentaire traité :
https://github.com/ReC82/Dig/issues/154#issuecomment-7914395098 (OWNER, 21/12 13:57 UTC) — « retirer plafond mensuel
local supplémentaire 20 USD, conserver garde-fous crédits prépayés, aucun achat/recharge automatique ni dépassement.
Vérifier si possible recharge fournisseur désactivée ; si non vérifiable signaler, ne pas prétendre garantie. Ne pas
bloquer fonctionnalités sur nouvelle demande GO image. » (réponse à la question 1 de la session précédente).

**État réel** : voir « Déploiement » ci-dessous.

**Changements** (outillage interne des sessions, rien de visible en jeu) :
- `tools/icons/ai-budget.js` : `MONTHLY_GUARD_DEFAULT_USD = null` → plus aucun refus `AI_MONTHLY_GUARD` par défaut ;
  `preflight()` rend `guardUsd: null, remainingUsd: null` ; `resolveMonthlyGuard()` ne rend un plafond que si le
  propriétaire en réactive un (`DIG_AI_MONTHLY_GUARD_USD=<montant>` dans `~/.config/dig/openai.env`) ; l'environnement
  d'une session ne peut que poser un plafond **plus strict**, jamais relever celui du propriétaire.
- **Conservés** : arrêt sur crédits épuisés (`insufficient_quota` → aucun appel 6 h, signalement, tâche continuée sans
  API), plafond par lot (`DIG_IMAGE_BUDGET_USD`, fichier du propriétaire non modifié), 1 image/appel, 2 essais max,
  journal commun. Panel admin (Budget IA) inchangé.
- `tools/icons/ai-usage.js`, `generate.js`, `openai-images.js`, `tools/i18n/translate.js` : gèrent « aucun garde-fou ».
  `node tools/icons/ai-usage.js` affiche maintenant : `2026-12 : 11.20 USD estimés — aucun garde-fou mensuel local
  (limite = crédits prépayés)`.
- `CLAUDE.md` (section #154) et `docs/AI-API-POLICY.md` (§1 nouvelle sous-section, §2, §4, §5) : GO inscrit ; puce
  « ne bloquer aucune fonctionnalité en redemandant un GO image ».
- `test/ai-api-policy-154.test.js` : défaut sans garde-fou (même avec 150 USD dépensés), épuisement toujours bloquant,
  réactivation par le propriétaire, bilan sans garde-fou, présence de la règle dans la doc.

**Recharge automatique OpenAI — non vérifiable** (signalé, aucune garantie prétendue) : son état n'est visible que dans
le tableau de bord OpenAI (Billing). La clé de Dig est une clé de projet, sans droit de facturation ; aucune clé
d'administration n'existe sur la machine (et aucune ne sera créée). Aucune session ne peut donc la contrôler.
**À vérifier par toi** : platform.openai.com → Settings → Billing → *Auto recharge* = **désactivé**. Tant que c'est le
cas, la limite réelle est le solde prépayé (un refus `insufficient_quota` n'est pas facturé).

**Choix faits seuls** : garde-fou mis à « aucun » (et non supprimé du code) pour rester réversible par le propriétaire
sans session ; une valeur illisible dans la configuration = aucun garde-fou (le propriétaire a demandé le retrait).

**Tests** : branche `npm test` 1814/1814, et 1814/1814 sans fichier de clé (`HOME` temporaire) ;
`check-player-changelog.js` : 84 entrées valides.

**API IA** : aucun appel IA.

**Changelog joueur / Bientôt** : aucune entrée (outillage interne ; ligne `Changelog-joueur: aucun` dans le commit) ;
aucune annonce Bientôt concernée.

**Décisions demandées au propriétaire** : aucune décision nécessaire. Action conseillée (hors session) : vérifier
l'*Auto recharge* OpenAI ci-dessus.

**Restant** : alignement de la consigne DIGORCH hors dépôt (§6 de `docs/AI-API-POLICY.md`, propriétaire).

**Déploiement du 21/12 (soir)** : **Déployé en production (SHA `d6e53e8`) — en attente de lecture du propriétaire**.
Branche `docs/154-politique-api-ia` (commit `ff1f33f`) intégrée dans develop `d6e53e8` (arbre identique à la branche
testée). Release `d6e53e8` : `npm ci` + `npm test` 1814/1814 ; GitHub Actions develop `d6e53e8` **success**
(https://github.com/ReC82/Dig/actions/runs/50860579815) ; copie de la base de production démarrée sur la release :
`/health` ok, `/api/version` = `1.0.0+d6e53e8`, empreintes des 6 tables joueurs identiques avant/après. `main` avancé
en avance rapide `5d9f3c1 → d6e53e8` ; `deploy.sh` (script de la release) : sauvegarde vérifiée
`dig-20261221-185604-pre-deploy-d6e53e8.sqlite`, santé et version OK. Après : les 2 domaines → 200 et `/api/version` =
`1.0.0+d6e53e8` ; journal sans erreur ; `quick_check` ok ; empreintes des 6 tables joueurs identiques à la sauvegarde.
Retour arrière : `git reset --keep 5d9f3c1` + redémarrage (aucune migration). Test en jeu : aucun (rien de visible) —
lecture de la section #154 de `CLAUDE.md` ; facultatif : `node tools/icons/ai-usage.js` n'affiche plus de garde-fou.
Classement : **Après lancement** (outillage interne).

## Reprise du 24/12/2026 — image individuelle sans plafond obligatoire + assets IA et animations = « livré »

Commentaires du propriétaire pris en compte : https://github.com/ReC82/Dig/issues/154#issuecomment-8035413188 (reprise
de file, 14:02 UTC) et https://github.com/ReC82/Dig/issues/154#issuecomment-8037967776 (instruction permanente,
15:31 UTC).

**État réel** : **Déployé en production (SHA `2222f31`) — en attente de recette**. Admin et documentation seulement,
rien de visible pour les joueurs.

### Changements

1. **Image IA unique de monument sans plafond obligatoire** (`server/monumentRoutes.js`) : le refus « plafond de dépense
   ACTIF exigé » (`cap_required`, garde-fou #132 signalé par #162) est retiré. Le bouton « 🎨 Générer UNE image IA »
   (`public/admin/monuments-admin.js`) est ouvert dès que l'API est configurée ; textes de la fiche, aide (`admin-ux.js`)
   et `docs/admin-navigation.md` harmonisés.
2. **Conservés** : une image par appel, une génération à la fois (monument + `blockAi`), quota anti-spam du panel
   (40 appels IA / 24 h), plafond ⚙ Config → Budget IA **facultatif** appliqué seulement s'il est activé (refus
   `cap_reached`), coût et modèle journalisés (`block_ai_calls` + journal commun), permissions admin, validation
   manuelle de l'image candidate.
3. **Arrêt sur crédits épuisés dans le panel** (`server/blockAi.js`, tous les appels IA du panel) : un refus du
   fournisseur pour crédit/facturation (`insufficient_quota`…) rend `quota_exhausted` (402) avec un message clair, sans
   essai automatique ; nouvel appel refusé pendant 60 min tant qu'aucun appel n'a réussi depuis. Code d'erreur transmis
   par les routes monuments et conservé dans l'état de l'image.
4. **Audit des autres garde-fous** (`docs/AI-API-POLICY.md` §4 et §5) : lots de l'atelier d'icônes (lot seulement avec
   plafond actif, 40 images de lot / 24 h) **conservés** comme contrôle de lot ; image unitaire de l'atelier déjà sans
   quota ni plafond (#110) ; outils hors ligne déjà sans garde-fou mensuel (21/12). Aucune autre exigence de plafond pour
   une image individuelle trouvée dans le code (`grep cap_required` : plus aucune occurrence).
5. **Instruction permanente « assets IA + animations = livré »** inscrite dans `CLAUDE.md` (nouvelle section),
   `docs/AI-API-POLICY.md` (§1, nouvelle sous-section) et la checklist de recette `docs/UX-MOBILE.md` (critères **U13**
   visuels IA de chaque nouvel élément de jeu, **U14** feedback/animations contextuelles, `prefers-reduced-motion`).
   Rattrapage graphique (œuf « Objets spéciaux », Village, icône rapide de rune) renvoyé à #167, basse priorité.
6. **Consigne DIGORCH externe** : non modifiée (hors dépôt, `/opt` interdit). Texte à intégrer par la procédure
   administrateur #101/#139 consigné dans `docs/AI-API-POLICY.md` §6 (« Ajout du 24/12/2026 »). Le patch #101
   (`docs/claude-reports/ticket-101/`) n'a pas été touché, pour ne pas casser ses empreintes.

### SHA, tests

- Branche `fix/154-plafond-image-individuelle` (commit `aff438f`), intégrée dans develop **`2222f31`** (arbre identique
  à la branche testée).
- Tests locaux : `npm test` **1854/1854**, et **1854/1854** sans fichier de clé (`HOME` temporaire) ;
  `check-player-changelog.js` 86 entrées valides. Nouveaux/maj : `test/ai-single-image-154.test.js` (image sans plafond,
  plafond facultatif `cap_reached`, un appel à la fois, `quota_exhausted` sans essai automatique + pause, code et UI sans
  `cap_required`), `test/inventory-monuments-132.test.js` (HTTP), `test/admin-domains-162.test.js`,
  `test/ai-api-policy-154.test.js`. Transport factice : aucune image payante générée.
- **GitHub Actions** : develop `2222f31` **success** — https://github.com/ReC82/Dig/actions/runs/51636081847 ;
  run main `2222f31` lancé après le push (https://github.com/ReC82/Dig/actions/runs/51638678897, en file au moment du
  rapport).
- **Version servie** : `/api/version` = `1.0.0+2222f31` sur les 2 domaines.

### Déploiement

Release `2222f31` : `npm ci` + `npm test` 1854/1854. Copie de la base de production démarrée sur la release (port 3122) :
`/health` ok, version `1.0.0+2222f31`, empreintes des 6 tables joueurs identiques avant/après. `main` avancé
`b71acf2 → 2222f31` (11 commits, dont les commits outillage/docs #101 déjà dans develop) ; `deploy.sh` de la release :
sauvegarde vérifiée `dig-20261224-185446-pre-deploy-2222f31.sqlite`, santé + version OK. Après : 2 domaines 200,
journal sans erreur, `quick_check` ok, empreintes des 6 tables joueurs identiques à la sauvegarde. Aucune migration.
Retour arrière : `git -C /home/ubuntu/Dig reset --keep b71acf2` + redémarrage.

**Test à faire par le propriétaire** (admin, ~1 min) : Panel → domaine Monuments → 🎅 Monuments, Plafond ⚙ Config → Budget IA
désactivé : la ligne d'état indique « Image IA unique (facultative) : possible — … aucun plafond à saisir » et le bouton
« 🎨 Générer UNE image IA » est cliquable. (Le cliquer génère réellement une image payante : seulement si tu veux cette
image ; elle arrive en candidate à valider.) Si un plafond est activé et dépassé, le refus indique le plafond.

Classement : **Après lancement** (outillage admin + documentation).

### API IA

Aucun appel IA (tests avec transport factice). Recharge automatique OpenAI : **toujours non vérifiable** depuis la machine
(clé de projet sans droits de facturation) — à vérifier dans le tableau de bord OpenAI ; aucune vérification prétendue.

### Changelog joueur / Bientôt

Aucune entrée (outil admin et documentation ; ligne `Changelog-joueur: aucun (…)` dans le commit). Aucune annonce Bientôt.

### Choix techniques faits seul

- Pause de **60 min** (et non 6 h comme les outils hors ligne) après un refus « crédits épuisés » dans le panel : un clic
  humain, pas de boucle ; le propriétaire peut recréditer puis relancer vite. Réglable : `PANEL_EXHAUSTION_PAUSE_MIN`
  (`server/blockAi.js`).
- Quota panel 40 appels / 24 h et règle « lot = plafond actif » de l'atelier conservés (contrôles anti-spam / de lot
  explicitement préservés par le propriétaire).
- Règle U13/U14 ajoutée à la checklist existante (`docs/UX-MOBILE.md`) plutôt qu'à un nouveau fichier.

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Action hors session conseillée : intégrer le texte §6 « Ajout du 24/12/2026 »
lors de l'intervention #101/#139 ; vérifier l'*Auto recharge* OpenAI.

### Reste à faire

Alignement de la consigne DIGORCH externe (procédure #101, propriétaire). Rattrapage graphique : #167.

### Nettoyage fin de ticket (24/12)

**Nettoyage fin de ticket #154** : 3 élément(s) supprimé(s) (360.3 Mo) · libre 23.52 Go → 23.87 Go · conservés 0 · échecs 0
(dossier de session, worktree de release `release-2222f31`, worktree du ticket ; branche conservée). Commentaire GitHub :
https://github.com/ReC82/Dig/issues/154#issuecomment-8041762236
