# Politique permanente — API IA autorisées par défaut dans les crédits disponibles (#154)

Décision du propriétaire du **19/12/2026** (ticket https://github.com/ReC82/Dig/issues/154). Elle **remplace** les
autorisations ponctuelles d'usage d'API IA demandées jusqu'ici ticket par ticket (voir « Harmonisation » plus bas).
Résumé court dans `CLAUDE.md` (section « API IA autorisées par défaut »), chargé par chaque session Claude/DIGORCH.

## 1. Règle

- **Par défaut, l'usage des API IA est autorisé pour toute tâche approuvée** (ticket confié par le superviseur, GO du
  propriétaire), y compris la création d'**assets graphiques** (illustrations, icônes, vignettes, tilesets), **sauf
  interdiction explicite du propriétaire** dans le ticket ou un commentaire (« aucun coût IA », « pas de nouvelle
  dépense IA », « réutiliser les assets provisoires »…). Une interdiction explicite prime toujours.
- **Dans les crédits disponibles seulement.** Le budget est tenu par le propriétaire : recharges OpenAI prépayées
  d'environ 20 EUR, périodiques, et un abonnement Claude d'environ 100 USD/mois.
- **Interdits sans exception** : acheter du crédit, activer ou modifier une recharge automatique, changer
  d'abonnement ou de formule, activer une facturation hors enveloppe (« extra usage », dépassement), contourner un
  épuisement par un autre compte, une autre clé ou un autre fournisseur payant. Aucune modification de la
  configuration du propriétaire (`~/.config/dig/openai.env`) ni lecture/affichage de clé.
- **Pas de validation humaine intermédiaire** (prompt, proposition, essai) sauf demande explicite du propriétaire
  dans le ticket. La **publication côté joueurs** suit la politique bêta #139 (GO de la fonctionnalité, tests,
  activation). Un choix de **style** réservé par le propriétaire dans un ticket reste le sien (pas de re-comparaison).
- **Priorités inchangées** : les P0 et urgences passent avant toute génération d'assets.
- Hors périmètre : les autres projets du serveur (clé partagée historique avec Jury Central : jamais utilisée pour
  autre chose que Dig, jamais touchée).

### Autorisation générale images du 21/12/2026

Commentaire du propriétaire (https://github.com/ReC82/Dig/issues/154#issuecomment-7910447083) : l'utilisation de
l'API de génération d'images est autorisée sur **tous les tickets Dig précédents, actuels et futurs** lorsque c'est
nécessaire, **sans demander un GO par image**. Conditions : respecter les crédits disponibles, **une image par appel**,
**réutiliser les assets pertinents**, journaliser coûts et modèle, ne jamais engager de nouvel abonnement ni de
recharge automatique. Elle **remplace les anciennes restrictions d'API image des tickets** (voir §5) mais **ne vaut pas
GO de gameplay non validé** : générer une image ne publie ni n'active une fonctionnalité, qui suit toujours #139.
Une interdiction explicite écrite par le propriétaire **après** le 21/12/2026 dans un ticket reste prioritaire.

### GO du propriétaire du 21/12/2026 : garde-fou mensuel retiré

Commentaire du propriétaire (https://github.com/ReC82/Dig/issues/154#issuecomment-7914395098) : **retirer le plafond
mensuel local supplémentaire de 20 USD**, **conserver les garde-fous des crédits prépayés**, aucun achat, aucune
recharge automatique ni dépassement ; vérifier si possible que la recharge fournisseur est désactivée, sinon le
signaler sans prétendre à une garantie ; **ne pas bloquer de fonctionnalité sur une nouvelle demande de GO image**.

- `tools/icons/ai-budget.js` : `MONTHLY_GUARD_DEFAULT_USD = null` → plus aucun refus `AI_MONTHLY_GUARD` par défaut.
  Le propriétaire (et lui seul) peut en réactiver un en ajoutant `DIG_AI_MONTHLY_GUARD_USD=<montant>` à
  `~/.config/dig/openai.env` ; une session peut seulement se fixer un plafond plus strict par l'environnement.
- Conservés : arrêt sur crédits épuisés (`insufficient_quota` → aucun appel pendant 6 h, signalement, tâche continuée
  sans API), plafond par lot, une image par appel, 2 essais max, journal.
- **Recharge automatique OpenAI : non vérifiable depuis la machine.** Son état n'est exposé que dans le tableau de bord
  OpenAI (Billing) ; la clé de Dig est une clé de projet, sans droit d'administration ni de facturation, et aucune
  clé d'administration n'est installée (et n'en sera pas créée). Aucune session ne peut donc garantir qu'elle est
  désactivée : **à vérifier par le propriétaire** dans *Settings → Billing → Auto recharge* (doit être OFF). Tant que
  c'est le cas, la limite réelle est le solde prépayé (refus `insufficient_quota` non facturé).

## 2. Fournisseurs : nature réelle, limites, garanties d'arrêt (vérifié le 20/12/2026)

| | OpenAI (API) | Claude (Anthropic) |
|---|---|---|
| Nature | **Crédit API prépayé** (clé dans un fichier propre à Dig, référencé par `~/.config/dig/openai.env`) | **Abonnement Claude Max** (palier « max 5x », ~100 USD/mois, facturé par l'abonnement mobile) utilisé par Claude Code ; **pas une enveloppe d'API** |
| Utilisé par | panel admin (atelier d'icônes, assistants texte, vérification du sujet), outils hors ligne (`tools/icons`, `tools/village`, `tools/monuments`, `tools/news`, `tools/i18n`) | sessions Claude Code / DIGORCH (texte, code, analyse, rédaction) |
| Capacités | images (`gpt-image-2.5-flare` génération, `gpt-image-2.5-sunburst` édition avec référence), texte (`gpt-6-luna` par défaut, `tools/icons/text-model.js`) | texte, code, analyse, lecture d'images ; **aucune génération d'image** |
| Clé sur la machine | oui (fichier de clé, jamais lu par les sessions) | **non** : aucune clé `ANTHROPIC_API_KEY` ; le serveur de jeu n'appelle pas Claude |
| Arrêt à l'épuisement | crédits prépayés : à solde nul l'API répond **429 `insufficient_quota`** (refus non facturé). **Seule exception : recharge automatique** — son état n'est pas lisible depuis la machine (tableau de bord OpenAI, pas de clé d'administration) → le propriétaire la garde désactivée (non vérifiable par les sessions, §1) | limites d'usage de l'abonnement (fenêtres de 5 h et hebdomadaire) ; **« extra usage » désactivé** sur le compte (`hasExtraUsageEnabled: false`) → arrêt à la limite, pas de dépassement facturé ; digorch suit déjà le quota |
| Interchangeables ? | **Non.** L'abonnement Claude ne paie pas d'appels API (ni Anthropic ni OpenAI) et les crédits OpenAI ne prolongent pas Claude. Une session qui atteint sa limite Claude s'arrête proprement (statut `RUNNING` + `next_action`), elle ne bascule vers aucun service payant. | |

Choix du fournisseur et du modèle : selon la **capacité réelle**, le **coût** et la **qualité**. Claude (la session
elle-même) pour le texte, le code, l'analyse et la rédaction quand c'est pertinent ; génération d'image **uniquement**
avec un modèle effectivement compatible (aujourd'hui OpenAI Images). **Repli autorisé** dans les crédits disponibles
(ex. `gpt-6.1-terra` si `gpt-6-luna` échoue, génération sans référence si l'édition est refusée), jamais vers un
service non configuré ou facturé hors enveloppe.

## 3. Procédure d'appel (outils hors ligne des sessions)

1. **Avant** : vérifier que le ticket n'interdit pas la dépense ; réutiliser un asset existant s'il convient.
2. **Une image par appel** (`n: 1`, une commande = une image ou un petit lot ≤ `DIG_IMAGE_MAX_PER_RUN`).
3. **Contrôle qualité** de chaque résultat (`process.js` / scripts `process-*.js` du lot, vérification visuelle dans le
   vrai composant, captures 320/390/PC pour un écran — critère U10 de `docs/UX-MOBILE.md`).
4. **Essais bornés** : au plus **2 essais par asset** ; jamais de nouvel essai automatique après une erreur 4xx
   (requête refusée, modération) ; 429 de **débit** : attendre le délai indiqué une fois ; 429 **`insufficient_quota`** :
   **aucun** nouvel essai (étape 6).
5. **Journal** : chaque appel, réussi ou non, dans le journal commun `~/.local/state/dig-icons/ledger.jsonl` (source,
   cible, modèle, point d'accès, paramètres, usage, coût estimé, durée) et dans le journal dédié au lot
   (`<lot>.jsonl`). Le panel écrit aussi dans le journal commun. `node tools/icons/ai-usage.js` en fait le bilan
   (mois, sources, modèles, échecs, épuisement) : **à citer dans le rapport du ticket** (appels, modèle, coût estimé).
6. **Épuisement** : signaler dans le rapport, le commentaire du ticket et le statut (« crédits OpenAI épuisés le … »),
   puis **continuer la tâche sans API** (assets existants, provisoires, emoji, ou lot remis à plus tard) ; jamais de
   recharge, jamais d'autre clé.

## 4. Garde-fous techniques (dépôt)

| Garde-fou | Où | Règle |
|---|---|---|
| Plafond **par lot** | `DIG_IMAGE_BUDGET_USD` (openai.env, 3 USD) appliqué au journal **du lot** par `checkBudget` | borne un lot d'assets (~12 images) ; `tools/icons/generate.js` utilise désormais `icons-<matériau>.jsonl` |
| Garde-fou mensuel local de tout Dig — **retiré le 21/12/2026** | `tools/icons/ai-budget.js`, `DIG_AI_MONTHLY_GUARD_USD` (**aucun par défaut** ; réactivable par le propriétaire seul dans openai.env) | s'il est réactivé : dépense estimée du mois civil UTC (journal commun, panel compris) + réservation ≤ garde-fou, sinon refus `AI_MONTHLY_GUARD`. L'environnement peut seulement poser un plafond **plus strict** |
| **Arrêt sur crédits épuisés** | `ai-budget.exhaustion()`, `openai-images.callImages()` (`err.quotaExhausted`) | après un refus `insufficient_quota` non suivi d'un succès : aucun appel pendant 6 h (`AI_EXHAUSTED`), puis un seul essai (non facturé s'il est refusé) |
| Une image / un appel à la fois | client commun (`n: 1`), panel (une génération à la fois, quotas 24 h) | inchangé |
| Panel admin | ⚙ Config → Budget IA (`server/aiSpendCap.js`) | **inchangé** : plafond désactivé par défaut (décision du 03/11), réactivable par l'admin ; ses dépenses figurent dans le journal commun (bilan `ai-usage.js`) |
| Traductions IA | `tools/i18n` | plafond par commande (`--max-usd`) + arrêt sur épuisement (+ garde-fou mensuel seulement s'il est réactivé) |

Les montants du journal sont des **estimations** (usage renvoyé par l'API × tarifs configurés) : le solde réel est
celui du tableau de bord OpenAI. Depuis le 21/12/2026 il n'y a plus de garde-fou mensuel local : la limite est le
solde prépayé, à condition que la recharge automatique reste désactivée (vérification par le propriétaire, §1).

Pourquoi un changement : l'ancien plafond « cumulé depuis le début » de #22 (3 USD) était dépassé depuis octobre
(19 USD au 20/12, dont 10,73 USD en décembre) ; les sessions contournaient en créant un journal par lot, et
`tools/icons/generate.js` et `tools/i18n` refusaient tout appel. Le plafond devient explicitement **par lot**, et la
vraie limite (crédits prépayés) est couverte par l'arrêt sur épuisement (garde-fou mensuel de 20 USD ajouté le 19/12,
retiré par le propriétaire le 21/12).

## 5. Harmonisation des anciennes restrictions

| Restriction antérieure | Source | Statut après #154 |
|---|---|---|
| « Générer des images payantes hors du cadre #22 » interdit ; « au plus 3 propositions par matériau » | consigne DIGORCH (`/opt/dig-orch/session_prompt.md`, hors dépôt) | **Remplacée** : images autorisées pour toute tâche approuvée, 1 image/appel, 2 essais max par asset, garde-fous §4. Texte proposé §6 |
| « Dépense externe significative » interdite sans validation | consigne DIGORCH | **Précisée** : les appels API dans les crédits disponibles ne sont plus une « dépense externe » à valider ; achat de crédit, recharge, abonnement, AWS, services nouveaux restent interdits |
| Exceptions #139 : « dépenses d'API (images IA) » jamais activées sans décision spécifique | `CLAUDE.md` (politique bêta) | **Retirée** de la liste (remplacée par un renvoi à #154) ; un ticket qui interdit la dépense reste respecté |
| Plafond cumulé `DIG_IMAGE_BUDGET_USD` « jamais modifié » | #22, `tools/icons` | **Conservé comme plafond par lot** (fichier du propriétaire toujours non modifié) |
| Plafond du panel désactivé par défaut | décision du 03/11, `server/aiSpendCap.js` | **Inchangé** (outil du propriétaire) |
| « 2027 : rien ne sera dépensé avant accord sur le budget » | `docs/EVENEMENTS-CALENDRIER-IA-2027.md` | **Question budget levée** (crédits disponibles) ; le chantier lui-même attend toujours son GO (périmètre, publication) |
| « Aucun coût IA » / « Pas de nouvelle dépense IA » / « réutiliser les assets provisoires » dans un ticket | commentaires du propriétaire (#136 18/12, #136 19/12 13:03 et 13:12…) | **Levées pour les images par l'autorisation générale du 21/12** (§1) : génération permise si nécessaire, après réutilisation des assets pertinents. Une interdiction écrite après le 21/12 prime |
| Quota atelier 40 images / 24 h, une génération à la fois | #40/#110, panel | inchangé |
| Clé jamais lue, affichée ni journalisée | règles de session | inchangé |

## 6. Texte proposé pour la consigne DIGORCH (à recopier par le propriétaire, hors session)

La consigne `/opt/dig-orch/session_prompt.md` appartient à root et les sessions ne la modifient pas. `CLAUDE.md`
(chargé à chaque session) suffit à appliquer la règle ; pour aligner la consigne, remplacer dans « Interdit » la
mention « générer des images payantes hors du cadre #22 ci-dessous » par :

> utiliser une API IA hors du cadre #154 (`docs/AI-API-POLICY.md` : autorisé par défaut pour les tâches approuvées
> dans les crédits disponibles, une image par appel, essais bornés, journal, garde-fous ; jamais d'achat de crédit,
> de recharge automatique, de changement d'abonnement ni de dépassement ; interdiction explicite du propriétaire
> prioritaire)

et la section « Ticket #22 (icônes) — cadre de génération autorisé » par un renvoi à ce document (la direction
artistique « pierre C » et `defaultLibrary = legacy` jusqu'à validation visuelle restent propres au ticket #22).

## 7. Rapport de ticket

Section « API IA » : appels (nombre, modèle, point d'accès), coût estimé, essais refusés, sortie de
`node tools/icons/ai-usage.js` (mois / garde-fou éventuel / épuisement), ou « aucun appel IA ».
