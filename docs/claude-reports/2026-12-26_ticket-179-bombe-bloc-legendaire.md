# Ticket #179 — Avertissement obligatoire avant de bombarder un bloc légendaire

- Ticket : [#179 — [P1][UX Minage] Avertissement obligatoire avant de bombarder un bloc légendaire](https://github.com/ReC82/Dig/issues/179)
- Branche : `feature/179-bomb-legendary-warning`
- Session DIGORCH du 26/12/2026

## 1. État réel

**Déployé en production (SHA `5c8f798`) — en attente de recette du propriétaire.**

## 2. Résultat visible pour le joueur

- Sur un **bloc légendaire** (émeraude, diamant — rareté « légendaire » du catalogue publié, plus tout matériau ciblé par
  l'œuf fossile), le maintien de 2 s de la bombe (#151) se déroule comme avant ; **à la fin des 2 s, avant tout débit**, une
  vraie fenêtre s'ouvre :
  « **Bloc légendaire** — Es-tu sûr de vouloir utiliser une bombe sur ce bloc légendaire ? Le détruire avec une bombe
  t'empêche de trouver un œuf. »
  - illustration : le bloc lui-même (bibliothèque d'icônes v1), la bombe choisie et l'**œuf fossile barré** (asset IA
    existant `assets/creatures/v1/oeuf-fossile-256.webp`, réutilisé : aucune dépense IA) ;
  - si le bloc est naturel, éligible, avec un œuf réellement disponible pour ce joueur : ligne verte « Miné à la main, ce
    bloc aurait 10 % de chance de te donner un œuf fossile. » — sinon **aucune promesse** (profondeur < 250 m, bloc
    transformé par une rune, édition épuisée ou déjà obtenue, drop fermé dans le panel, vérification anti-bot) ;
  - rappel discret « 🎇 Charge à gemmes sur Diamant » ;
  - **« Continuer à miner »** = bouton principal (focus, Échap) : fenêtre fermée, rien débité, petite bulle « Bombe rangée :
    rien n'a été débité. » ; **« Utiliser la bombe »** = action distincte, plus discrète (rouge).
- La fenêtre ne se ferme **pas** avec un tap de minage : le fond capte tous les touchers (le bloc n'est pas frappé), focus
  piégé dans la fenêtre.
- Elle se range sans débit si le bloc change (Auto-Dig, autre appareil), à l'expiration (≈ 60 s) ou à la déconnexion ;
  elle revient à **chaque** maintien (aucun « ne plus demander », rien de mémorisé).
- Blocs non légendaires : flux #151 strictement inchangé (explosion directe à 2 s).
- FR / EN / NL / ES (tutoiement) ; italien et autres langues → repli anglais comme le reste du module bombes.

## 3. Changements techniques

| Fichier | Changement |
|---|---|
| `server/bombs.js` | `use()` : sur un bloc légendaire (affiché OU nature d'origine), la demande sans jeton est refusée `409 legendary_confirm` **avant tout débit**, avec un jeton à usage unique (`ackToken`, 128 bits, 60 s) lié au compte, à l'onglet de jeu (`controllerId`), au bloc (graine, n°, profondeur, matériau) et à la bombe, plus l'indication `egg` ; la seconde demande avec `legendaryAck` est vérifiée (`legendary_ack_expired` / `legendary_ack_invalid`, sans débit) puis le jeton est consommé avec le débit. Un seul jeton en attente par compte ; essai frauduleux = jeton détruit. `legendaryIds()` exposé dans `GET /api/bombs` (`legendary`). Journal `bomb_use` : `legendaryConfirmed: true`. |
| `server/creatures.js` | `eggHintForBlock()` — **lecture seule** (drop publié, audience, chance, matériau ciblé, bloc naturel, palier, éditions accessibles, limite par joueur, anti-bot). Aucune règle de tirage ni de Rage modifiée. |
| `public/js/bombs.js` | fenêtre modale `#bomb-legend-modal`, textes ×4 langues, double clic bloqué (`lg.busy` + même clé de requête idempotente), fermeture sur changement de bloc / expiration / reset, maintien bloqué tant que la fenêtre est ouverte. |
| `public/css/style.css` | styles `.bomb-legend-*` (animation d'entrée 180 ms, désactivée en `prefers-reduced-motion`). |
| `server/content/changelog/2026-12-26-bombe-bloc-legendaire.json` | entrée joueur `feature` / `minor` / `registered` / lien `dig`. |
| `test/bombs-legendary-179.test.js` | 8 tests (voir §5). `test/bombs-146.test.js` : l'utilisation réelle sur émeraude passe par la confirmation. |
| `test/e2e/bombs-legendary-179.e2e.js` | parcours Chromium réel 320 / 390 / PC + EN/NL/ES. |

Aucune migration, aucune table, aucun réglage ajouté. Aucune donnée joueur touchée.

## 4. SHA, procédure de test

- Commit fonctionnel : `b0d8316` (branche `feature/179-bomb-legendary-warning`).
- **SHA sur `develop` = SHA déployé : `5c8f79818d90923dd7c870976ae51e9d1f401222`** (merge `--no-ff`).

Tests automatiques : `node scripts/validate.js` (profil CRITIQUE car `server/creatures.js` est classé commun) ;
unitaires ciblés : `node --test test/bombs-legendary-179.test.js test/bombs-146.test.js`.
E2E : serveur de test (`NODE_ENV=test DB_FILE=$D/test-179.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js`) puis
`DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/bombs-legendary-179.e2e.js`.

## 5. Vérifications effectuées

- **Unitaires (8/8)** : liste protégée (diamant, émeraude ; pas pierre/rubis/granite) ; bloc non légendaire sans fenêtre ;
  1re demande refusée sans débit (sauvegarde, stock, `bomb_uses` identiques) ; seconde demande sans jeton → nouvelle
  confirmation (jamais mémorisée) ; confirmation = 1 bombe, double clic idempotent, jeton consommé (`already_bombed`
  ensuite) ; **aucun bypass** : jeton faux, mal formé, d'une autre bombe, d'un autre onglet, d'un autre compte, d'un autre
  bloc (Auto-Dig), expiré (borne 60 s), main de jeu perdue → refus sans débit ; préférence « ne plus confirmer » sans
  effet ; indication 10 % : 300 m et 250 m (seuil inclus) oui, 200 m non, émeraude oui, bloc runé non, œuf fondateur déjà
  détenu non, matériau non ciblé non ; **aucun œuf via la bombe** (tirage forcé `rand = 0` après la bombe → rien).
- **E2E Chromium 69/69** : 320×640 et 390×844 (tactile CDP réel), PC 1280×900 (souris), puis EN/NL/ES en 390 : fenêtre
  après 2 s, bloc et stock intacts avant décision, focus sur « Continuer à miner », fenêtre entière à l'écran, tap sur le
  fond (à l'emplacement du bloc) sans effet, annulation sans débit puis minage normal, fenêtre rouverte au maintien
  suivant, bloc changé → fenêtre rangée sans débit, double clic « Utiliser la bombe » → une explosion (+1 m) et une bombe
  débitée, pierre → explosion directe sans fenêtre, aucune erreur console.
- **Suite complète locale** (`node scripts/validate.js`, profil CRITIQUE car `server/creatures.js`) : **265/265 fichiers, 1990/1990 tests verts, 13 min 37 s**, HOME isolé, preuve enregistrée pour l'arbre `c879edc95632` ; develop et release (arbre identique) : **preuve réutilisée**, rien relancé.
- GitHub Actions : voir §6.

### Recette UX (#139)

Captures réelles 320 / 390 / PC (+ EN/NL/ES) relues : fenêtre centrée, lisible, entièrement visible à 320 px, CTA de
44 px, hiérarchie claire (titre doré, question, action principale dorée, action risquée rouge et plus petite), contraste
suffisant, aucun long texte. U13 : illustration du bloc réel + œuf fossile IA existant réutilisé (aucun placeholder ajouté,
aucune nouvelle image nécessaire). U14 : animation d'entrée courte, désactivée en mouvement réduit, aucun flash ni
vibration. Non tenu / limite : l'œuf barré est volontairement assombri (lecture « interdit ») ; à ajuster sur retour.

## 6. Déploiement

- Release `5c8f798` : `npm ci`, preuve CRITIQUE réutilisée (arbre identique).
- Copie de la base de production démarrée en `NODE_ENV=production` (port 3122) : `/health` ok, `/api/version` = `1.0.0+5c8f798`,
  empreintes (lignes + hachage de toutes les colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** avant/après démarrage (aucune migration). Copie supprimée.
- Aucune génération IA en cours avant le déploiement (dernier appel 25/12 23:29 UTC).
- `main` avancé en avance rapide `0040c89 → 5c8f798` ; `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261226-010629-pre-deploy-5c8f798.sqlite`, `npm ci` non nécessaire, santé + version OK.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+5c8f798` ;
  journal `dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 0040c89` + `sudo systemctl restart dig` (aucune donnée à
  restaurer : aucun schéma modifié ; les jetons de confirmation sont en mémoire).
- **GitHub Actions : vert** — develop https://github.com/ReC82/Dig/actions/runs/51868167786 (success : contrôle rapide, suite complète 4/4 shards, **Verdict (CRITIQUE)** success) ; main https://github.com/ReC82/Dig/actions/runs/51868491893 (success).

### Test fonctionnel à faire par le propriétaire

1. Avoir une **Charge à gemmes** (Boutique → 💣 Bombes) et tomber sur un **diamant ou une émeraude**.
2. Maintenir l'icône 💣 2 s → la fenêtre « Bloc légendaire » s'ouvre ; vérifier que la bombe n'est **pas** débitée et que
   le bloc est intact. Taper sur le fond (sur le bloc) : rien ne se passe.
3. « Continuer à miner » → fenêtre fermée, stock inchangé, le minage reprend.
4. Re-maintenir 2 s → la fenêtre revient ; « Utiliser la bombe » → le bloc explose, une seule bombe en moins, pas d'œuf.
5. Au-delà de 250 m, sans œuf fondateur : la ligne verte « 10 % » apparaît ; en dessous de 250 m ou après avoir obtenu
   l'œuf : elle n'apparaît pas.
6. Sur un bloc ordinaire (pierre…) : explosion directe comme avant, sans fenêtre.

Classement : **Après lancement** (protection UX P1, non bloquante).

## 7. Choix techniques faits seul

- **Confirmation exigée par le serveur** (et non par le seul client) : un client modifié ne peut pas sauter l'étape ; le
  jeton est la « autorisation » du ticket (bloc précis, session/onglet, bombe, borne de temps, usage unique).
- **Jetons en mémoire**, pas en base : aucune migration ; un redémarrage (déploiement) les annule → message clair
  « Confirmation expirée : le bloc est intact… », le joueur recommence le maintien.
- **Durée de validité : 60 s** (constante `LEGENDARY_ACK_TTL_MS`), la fenêtre se range 2 s avant. Réversible.
- **Matériaux protégés** = rareté `legendaire` du catalogue publié ∪ matériaux ciblés par le drop d'œufs : suit
  automatiquement le catalogue et le panel. Bloc transformé par une rune : protégé si le matériau affiché OU d'origine
  est légendaire, sans promesse d'œuf.
- **Bombes de TEST** (mode privé) : même fenêtre, par cohérence.
- La « confirmation standard » des bombes (`bomb_prefs`) n'est plus affichée côté client depuis #151 ; l'avertissement
  légendaire en est indépendant (testé avec `confirm: false`).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Restes / suites proposées

- Aucun reste fonctionnel dans le périmètre.
- Remarque hors périmètre : `test/e2e/bombs-hold-151.e2e.js` cherche un dossier `chromium-*` ; la machine n'a plus que
  `chromium_headless_shell-*` (le parcours #179 gère les deux).

## API IA

Aucun appel IA (ticket : « Pas de dépense IA ») ; illustration existante réutilisée.

## Changelog joueur et Bientôt

- Changelog : `server/content/changelog/2026-12-26-bombe-bloc-legendaire.json` (feature, minor, inscrits, lien `dig`).
- Bientôt : aucune annonce dédiée existante (l'annonce `bombes-specialisees` concerne les bombes déjà livrées) → pas de
  `replacesSoon`, aucune nouvelle annonce (livré actif directement).
- Points « nouveau » (#164) : sans objet (pas de nouvelle zone).
