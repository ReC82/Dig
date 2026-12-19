# Ticket #152 — [P1 urgent] Bêta S52 — ligue unique et suspension des promotions

Lien : https://github.com/ReC82/Dig/issues/152 — rapport du 19/12/2026 (session DIGORCH autonome).

## 1. État réel

**Déployé en production (SHA `f9af2a2`, 19/12/2026 16:16 Bruxelles) — en attente de recette.**
Le mode « ligue unique » est **actif** depuis le déploiement. Le regroupement des joueurs en Mimosa a lieu
**automatiquement à la clôture de S51**, lundi **21/12/2026 à 01:00 Bruxelles** (00:00 UTC), au début de S52.

## 2. Résultat et changements

Demande du propriétaire (19/12) : avant le défi de lundi, tous les joueurs dans la première ligue,
promotions/relégations suspendues jusqu'à un GO ultérieur, nouveaux inscrits dans la même ligue, rien de
perdu ni attribué deux fois, réactivation possible depuis l'admin.

Vérifié en production avant le changement :
- ligues : **id 1 = 🌼 Mimosa** (niveau 0, la première) et id 2 = 🥉 Bronze (niveau 1, créée à la clôture de S50) ;
- 8 comptes : 6 en Mimosa, 2 en Bronze ;
- S51 « Saison 51-2026 » (id 14) : 14/12 00:00 → **20/12 23:59:59 UTC** ; S52 commencera le
  **21/12 00:00:00 UTC = 01:00 Bruxelles** (l'horaire actuel, non modifié).

Ce qui change :
- **Nouveau réglage `league_mode`** (Config → 🏅 Saisons et ligues → « Mode de ligue ») :
  `promotion` (règle #19 habituelle) ou `single` (ligue unique). Il est passé à `single` par une décision
  appliquée une seule fois au démarrage (`issue152-single-league-2026-12-19`, journalisée dans
  `admin_config_decisions`, jamais rejouée, jamais appliquée par-dessus un réglage modifié dans le panel).
- **Clôture d'une saison en mode `single`** (`server/seasons.js`) : aucune promotion ni relégation ; dans la
  **même transaction** que la clôture, tous les comptes (ligue Bronze ou sans ligue) sont regroupés dans la
  ligue de base (niveau le plus bas = Mimosa). Le rapport de clôture contient `leagueMode: 'single'`, une
  ligne par ligue (`reason: 'single_league'`, 0 promu) et `singleLeague.moved` (chaque compte déplacé avec son
  ancienne ligue : trace d'audit). Un crash pendant la clôture annule tout ; la reprise ne déplace et
  n'attribue rien deux fois (clôture refusée sur une saison déjà close).
- **S51 n'est pas touchée** : ses lignes de classement, son classement figé (#29, avec le « rang dans la
  ligue » de S51), les points de récompense (#33), les badges et l'historique restent tels quels. Le
  regroupement vaut pour S52.
- **Nouveaux inscrits** : déjà placés dans la ligue de base (Mimosa) — inchangé.
- **Compagnies / duos (#82)** : indépendantes des ligues, non modifiées.
- **E-mail de fin de saison (#94)** : « Mimosa : N joueur(s) actif(s), pas de promotion (ligue unique de la
  bêta, promotions suspendues (#152)) » + « Ligue unique (#152) : tous les comptes commencent la saison
  suivante en Mimosa — 2 compte(s) regroupé(s) (… ← Bronze) ».
- **Jeu** : la règle de l'onglet Saison affiche « Ligue unique pendant la bêta : tout le monde est classé
  ensemble et il n'y a pas de promotion pour l'instant » ; l'aide « Ligues » a une ligne sur la ligue unique ;
  la fiche publique d'un joueur n'affiche plus « Nᵉ de sa ligue » (identique au rang général) en mode unique.
  `GET /api/seasons/current` expose `config.leagueMode`. FR/EN/NL/ES + IT (mémoire de traduction).
- **Réactivation** : Config → `league_mode` = `promotion` ; effet à la clôture suivante (promotions #19
  depuis Mimosa). Personne n'est remis automatiquement dans son ancienne ligue (la liste est dans le rapport
  de clôture de S51 si besoin).

Fichiers : `server/seasons.js`, `server/db.js`, `server/seasonMail.js`, `public/admin/admin.js`,
`public/js/main.js`, `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`,
`server/content/changelog/2026-12-21-ligue-unique-beta.json`, `test/single-league-152.test.js` (nouveau) ;
8 tests de promotion existants passent explicitement en mode `promotion` (ils testent la règle #19).

## 3. SHA et procédure de test

- Branche `fix/152-ligue-unique`, commit `91d055d` ; **`develop` = `f9af2a2`** (fusion `--no-ff`).
- `node --test test/single-league-152.test.js` : décision unique (et OFF du panel respecté) ; S51 avec
  6 Mimosa + 2 Bronze + 1 compte sans ligue ; crash pendant la clôture → rien n'a bougé ; reprise ×2 →
  0 promu, 3 comptes regroupés, lignes S51 identiques, classement figé avec les ligues de S51, une seule
  attribution de points, e-mail OK ; S52 : nouvel inscrit en Mimosa, classement de ligue = classement
  général ; clôture S52 sans déplacement ; réactivation → clôture S53 avec 4 promus. Contrôle de mutation :
  sans le regroupement, le test échoue.

## 4. Vérifications effectuées

- `npm test` : **1702/1702** sur la branche (sans le fichier de clé IA, `HOME` temporaire) et sur la release
  du SHA exact `f9af2a2`.
- GitHub Actions : `develop` `f9af2a2` → **success** (https://github.com/ReC82/Dig/actions/runs/50502055300).
  La branche `91d055d` (même arbre) → **failure par délai** : l'étape « Tests automatisés » a dépassé
  8 minutes sur le runner (`# fail 0` au moment de l'arrêt), aucun test en échec
  (https://github.com/ReC82/Dig/actions/runs/50500785840).
- **Répétition sur une copie de la base de production** (supprimée) : décision appliquée, clôture de S51
  simulée le 21/12 00:00:20 UTC → 0 promu (Mimosa 2 actifs, Bronze 1 actif), **2 comptes Bronze regroupés**,
  8/8 comptes en Mimosa, lignes S51 identiques, classement figé de 3 joueurs sur 2 ligues, aucun doublon de
  points, S52 id 15 « Saison 52-2026 » du 21/12 00:00 au 27/12 23:59:59 UTC.
- Copie de production démarrée en mode production (port 3122) : `/health` OK, version `1.0.0+f9af2a2`,
  empreintes des 6 tables identiques avant/après démarrage (seul ajout : la clé `league_mode`).
- Non effectué : essai navigateur (changement d'interface limité à deux textes et à une mention masquée).

Impact sur les données : aucun compte, sauvegarde, score ou classement réécrit au déploiement. À la clôture
de S51, seule la colonne `users.league_id` de 2 comptes passe de Bronze à Mimosa (règle demandée).

## 5. Déploiement

- SHA déployé : **`f9af2a2`** (précédent : `fc561bb`), par `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261219-161623-pre-deploy-f9af2a2.sqlite`.
- Après : les deux domaines → 200, `1.0.0+f9af2a2` ; journal sans erreur ; `quick_check` ok ; empreintes
  identiques à la sauvegarde ; `league_mode = single`, décision `applied` ; `/api/seasons/current` →
  `leagueMode: single`. Comptes : toujours 6 Mimosa / 2 Bronze (normal jusqu'à lundi 01:00).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep fc561bb` + redémarrage (avant lundi 01:00 :
  la clôture se ferait alors avec promotions). Plus simple : Config → `league_mode` = `promotion`.

### Test fonctionnel à faire par le propriétaire

1. Dès maintenant : Admin → Config → « 🏅 Saisons et ligues » → **Mode de ligue = single**. Jeu → Saison →
   règles : « Ligue unique pendant la bêta… ».
2. **Lundi 21/12 après 01:05** : e-mail de fin de S51 → « pas de promotion (ligue unique de la bêta…) » et
   « Ligue unique (#152) : … 2 compte(s) regroupé(s) ».
3. Jeu → Saison (S52) : tous les joueurs dans 🌼 Mimosa, un seul classement ; le classement final de S51
   reste visible dans l'historique avec ses rangs et points.
4. Admin → Ligues & Saisons → S51 close : rapport « single_league », 0 promu.
5. Créer un compte de test → ligue Mimosa.

Classement : **Bloquant MVP public** (conditions du défi S52 du 21/12).

## 6. Choix techniques faits seul

- **Regroupement à la clôture de S51, pas au déploiement** : la saison en cours enregistre la ligue actuelle
  du compte à chaque sauvegarde ; déplacer les comptes vendredi aurait modifié le classement par ligue de S51
  avant sa clôture. Faire le regroupement dans la transaction de clôture garantit l'atomicité, préserve S51
  et rend tout le monde égal au premier instant de S52.
- **Réglage persistant `league_mode`** plutôt qu'une pause par saison (#98) : la suspension dure jusqu'à un
  GO ultérieur, et l'admin doit pouvoir la lever.
- **Ligue Bronze conservée** (non supprimée) : historique S50/S51 et classements figés y font référence.
- **Pas de retour automatique dans l'ancienne ligue** à la réactivation : la liste est conservée dans le rapport
  de clôture si le propriétaire en décide autrement.

## 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 8. Reste à réaliser

- Lundi 21/12 après 01:05 : vérifier le rapport de clôture de S51 (`singleLeague.moved` = 2) et 8/8 comptes
  en Mimosa (session suivante ou propriétaire).
- **Après lancement** (commentaire du propriétaire du 19/12, « ne pas retarder ») : refonte visuelle de
  l'onglet Saison en ligue unique — rang/points simplifiés, classement individuel et duo mis en avant,
  podium compact, contraste, aide à la demande. À traiter dans un ticket UX dédié.
- Le contrôle de la vérification « récompenses/historique » sur capture mobile reste à faire après S51.

Changelog joueur : `server/content/changelog/2026-12-21-ligue-unique-beta.json` (nouveauté, `major`,
`availableAt` 21/12 00:00 UTC, comptes inscrits, écran Saison). Onglet Bientôt : aucune annonce (fonction
livrée et active directement, aucune `soonKey` existante). Drapeaux #139 : `league_mode` n'est pas un drapeau
d'avant-première ; inventaire `beta-flags-audit.js` inchangé (17 lignes, 1 restreinte documentée, 0 à examiner).
