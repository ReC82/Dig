# Ticket #82 — Compagnies : invitations avec pseudos proposés (28/12), écran simplifié (19/12), pilote duos de mineurs (18/12) et cadrage équipes/monuments (07/12)

Ticket : #82 — [P1][Compagnies] Invitations — suggestions de pseudos et erreur visible
Lien : https://github.com/ReC82/Dig/issues/82

## Session du 28/12/2026 (DIGORCH) — pseudos proposés et erreur visible dans la fenêtre

### État réel
**EN LIGNE — BÊTA RÉELLE (tous), SHA servi `148a968`.** Déjà livré : création du duo, invitation par pseudo ou lien,
classement (création et envoi validés par le propriétaire le 28/12, à ne pas redemander) → Cette session : pseudos proposés
pendant la saisie et résultat affiché dans la fenêtre. Branche `feature/82-compagnies-duos`. Classement : **après lancement**.

### Cause du défaut
Les messages du jeu s'affichent dans `#event-toasts` (`z-index` 999), la fenêtre Compagnies est à 1200 : toutes les erreurs
**et tous les succès** passaient derrière. Reproduit dans Chromium avec l'ancien script avant la correction.
Second défaut trouvé : l'actualisation toutes les 30 s redessinait la fenêtre et faisait perdre le champ en cours de saisie.

### Changements visibles
- Dès **2 lettres**, jusqu'à **6 pseudos** qui commencent par la saisie, sous le champ. Toucher un pseudo, ou ↓ puis Entrée, remplit
  le champ ; **rien n'est envoyé sans « Inviter »**. Échap ferme la liste, pas la fenêtre. « Recherche… » et « Aucun pseudo ne
  commence par… » s'affichent. La saisie exacte et le lien d'invitation restent disponibles.
- « déjà invité » : signalé et non sélectionnable. « déjà dans une compagnie » : signalé mais sélectionnable, car le serveur
  accepte cette invitation aujourd'hui (règle inchangée, le joueur ne peut rejoindre qu'après son départ).
- Erreur en rouge **sous le champ**, saisie gardée : pseudo inconnu, soi-même, déjà invité, trop d'invitations, compagnie complète,
  réseau coupé, erreur du serveur, trop d'essais. Succès en vert au même endroit. Traduit en FR/EN/NL/ES.
- Les autres actions de la fenêtre (créer, rejoindre, refuser, lien, annuler, exclure, quitter) affichent aussi leur résultat dedans.
- Clics répétés : une seule invitation. L'actualisation garde le champ, le curseur et la liste.

### Serveur et vie privée
`GET /api/companies/invitees?q=` : réservé au **fondateur d'une compagnie qui a une place libre** (pas d'annuaire public), début du
pseudo seulement, réponse limitée au pseudo et à son état d'invitation (ni ID, ni e-mail, ni délai, ni sanction). Comptes suspendus non
proposés. 30 recherches par minute et par compte (`RATE_COMPANY_SEARCH_MAX`), compteur séparé de l'invitation. L'invitation
est toujours revérifiée par le serveur. Score, éligibilité, règles du duo, saison : inchangés. Aucune migration.

Fichiers : `public/js/companies.js`, `public/css/companies.css`, `server/companies.js`, `server/companyRoutes.js`,
`server/rateLimits.js`, `test/companies-82.test.js`, `test/companies-http-82.test.js`, `test/e2e/companies-invite-82.e2e.js`.

### Vérifications
- Tests locaux : profil CRITIQUE (à cause de `server/rateLimits.js`), 322/322 fichiers, **2517/2517**, 15 min 54 s, arbre `36e0d1b0418d` ; preuve réutilisée pour `develop` et la release (arbre identique). Base : 81c6db9.
- GitHub Actions : success sur la branche (https://github.com/ReC82/Dig/actions/runs/52301497006), `develop` (https://github.com/ReC82/Dig/actions/runs/52304236153) et `main` (https://github.com/ReC82/Dig/actions/runs/52304613406).
- Chromium réel (`test/e2e/companies-invite-82.e2e.js`) : 320 FR/NL, 390 FR/ES, PC EN, tout réussi, défaut d'origine reproduit d'abord.
- Non testé sur un téléphone réel (clavier tactile compris).

### Recette UX
U1–U16 : tenus pour ce qui est touché. Pas d'écran ajouté, aucun défilement horizontal, actions visibles à 320, captures relues à
320, 390 et PC, liste dans le flux donc jamais coupée, accessible au clavier et au lecteur d'écran (liste de choix, alerte). U13/U14 : sans objet
(aucun nouvel élément de jeu).

### API IA
Aucun appel IA.

### Changelog et Bientôt
Entrée `2026-12-28-compagnies-invitation` (correction, mineure, inscrits). Bientôt : aucune annonce, fonction déjà active.

### Déploiement
`develop` et production : **`148a968`**, le 28/12 à 14:26. Sauvegarde vérifiée `~/backups/dig/dig-20261228-142627-pre-deploy-148a968.sqlite`.
Copie de la base de production démarrée avant : empreintes identiques. Après : 200 et `1.0.0+148a968` sur les deux domaines, `quick_check` ok,
journal sans erreur, données des joueurs et des compagnies identiques à la sauvegarde. Drapeaux : aucun changement.
Retour arrière : `git -C /home/ubuntu/Dig reset --keep 81c6db9` puis redémarrage (aucune migration).

### Test à faire en jeu (1 min)
Saison → 👥 Duo, avec une compagnie sans partenaire :
1. Taper deux lettres d'un pseudo connu → le pseudo apparaît sous le champ ; le toucher → il remplit le champ.
2. Taper `nexistepas` → Inviter → « Aucun joueur ne s'appelle « nexistepas » » en rouge sous le champ.

### Choix faits seul
- 2 lettres au minimum, comme la recherche des échanges, et 6 réponses au plus : les pseudos actuels font 4 à 9 caractères.
- Comptes suspendus absents sans explication, pour ne pas révéler une sanction.

### Décisions demandées
Aucune nouvelle. Les trois questions facultatives du 18/12 (début réel à 01:00, délai de 24 h après une exclusion, part d'un seul membre
éligible) restent sans effet sur cette livraison.

### Reste à faire
Rien dans ce périmètre. Repéré, non traité : les messages du serveur sans traduction (nom de compagnie refusé, délai de 24 h) restent en
français dans les autres langues ; ils sont maintenant visibles dans la fenêtre.

### Nettoyage
`end-ticket 82 --apply` : 1 élément supprimé (dossier de session, 15,1 Mo), 0 échec. Worktree de release retiré ; worktree du ticket retiré après intégration.

## Session du 19/12/2026 (DIGORCH) — écran Compagnies simplifié (recette mobile du propriétaire du 19/12)

### État réel
**Déployé en production (SHA 1789a97) — en attente de recette.** Branche `feature/82-compagnies-duos`
(commit fb39179), fusion `develop` 1789a97.

### Demande
Commentaire du propriétaire du 19/12 (13:17) : accès et formulaire visibles, mais UX non validée (énorme bloc de
règles avant création, aspect formulaire administratif, classement sous l'écran). GO de simplification urgente
avant le challenge S52, sans toucher au score ni à l'éligibilité, sans retirer les protections serveur.

### Changements (visibles)
- Titre court **👥 Compagnies** + pastille Bêta dans l'en-tête.
- Résumé de 2 phrases : « Fais équipe avec un autre mineur. Vos blocs cassés à la main s'additionnent dans un
  classement commun. » (EN/NL/ES traduits).
- Deux onglets en haut de la fenêtre : **Mon duo** | **🏆 Classement** → le classement est à un toucher, jamais
  sous l'écran (le rang de ma compagnie s'affiche sur l'onglet quand elle est classée ; le nombre d'invitations
  reçues sur « Mon duo »).
- Sans compagnie : invitations reçues / lien reçu en tête (bouton Rejoindre direct), puis **une ligne : champ nom +
  bouton Créer** (Entrée valide), une phrase de consentement compacte (« Créer ou rejoindre une compagnie, c'est
  accepter ses règles. ») et un lien discret **▸ Règles détaillées** (accordéon fermé par défaut, refermé à chaque
  ouverture de la fenêtre). Toutes les règles sont conservées (+ « ton classement individuel ne change pas »).
- Avec compagnie : nom + rang · score sur une ligne ; si le duo est incomplet, **l'invitation du partenaire passe
  en premier** (pseudo + Inviter sur une ligne, lien d'invitation), puis membres et conditions, verrouillage,
  règles repliées, journal replié, bouton Quitter discret en bas.
- Contraste : texte secondaire de la fenêtre en #c3c9d4 au lieu du gris global #6b7280 ; bordures plus visibles.
- Mise en page 320 px (marges réduites), 390 px et PC.

Fichiers : `public/js/companies.js`, `public/css/companies.css`, `test/companies-http-82.test.js`,
`server/content/changelog/2026-12-19-compagnies-ecran-simplifie.json`.

### Inchangé (vérifié par les tests existants)
Serveur intact : `acceptRules` reste exigé par `POST /api/companies` et `/join` (le client l'envoie au clic sur
Créer/Rejoindre, la phrase de consentement est affichée juste dessous), score, éligibilité, délais, verrouillage,
anomalies, panel admin : aucun changement.

### Vérifications
- `npm test` sur `develop` fusionné sans clé IA (`HOME` temporaire) : **1717/1717** ; release 1789a97 : **1717/1717**.
  (Un premier passage sur `develop` a échoué à 207 tests pour `node_modules` vide après un `npm ci` interrompu par
  moi — environnement, refait après `npm ci`.)
- Test ajouté : résumé ≤ 2 phrases en 4 langues, clés `rules_link/consent/tab_duo/tab_ranking`, plus de case à
  cocher, accordéon fermé par défaut, `acceptRules: true` toujours transmis.
- `node scripts/check-player-changelog.js` : 69 entrées valides.
- Essai navigateur (Chromium headless, port 3101, base de test) 320×640 FR, 390×844 FR/EN/ES, 1280×900 FR,
  320×640 NL : formulaire visible sans défilement (bouton Créer à 385 px de haut sur 320×640), aucun débordement
  horizontal, accordéon fermé, création réelle → vue « Mon duo » avec invitation en tête, onglet Classement.
- GitHub Actions `develop` 1789a97 : success (https://github.com/ReC82/Dig/actions/runs/50526863656).
- Non testé en navigateur : vue de l'invité qui reçoit une invitation (logique inchangée, rendu simplifié).

### Déploiement
Copie de la base de production démarrée en production (port 3122) : santé ok, version 1.0.0+1789a97, empreintes
`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques ; copie supprimée.
`main` avancé f82927e → 1789a97, `scripts/deploy.sh` de la release : sauvegarde vérifiée
`~/backups/dig/dig-20261219-201726-pre-deploy-1789a97.sqlite`, santé + version OK. Après : 200 et
`1.0.0+1789a97` sur dig.lodygames.com et dig.lodylands.com, `quick_check` ok, journal sans erreur, empreintes
joueurs identiques à la sauvegarde. Retour arrière : `git -C /home/ubuntu/Dig reset --keep f82927e` + redémarrage
(aucune migration).

### Test fonctionnel à faire par le propriétaire (téléphone puis PC)
1. Ouvrir 👥 (au-dessus du bloc) sans compagnie : titre « Compagnies », 2 phrases, onglets Mon duo / 🏆 Classement,
   une ligne « Nom de ta compagnie » + Créer, phrase de consentement, « ▸ Règles détaillées » fermé.
2. Toucher « Règles détaillées » → toutes les règles s'affichent ; refermer.
3. Toucher « 🏆 Classement » → classement de la saison immédiatement.
4. Créer une compagnie → la vue montre en premier « Inviter un partenaire » (pseudo + Inviter, lien d'invitation).
5. Depuis un 2e compte : invitation visible en haut de « Mon duo » (bouton Rejoindre), rejoindre → duo complet.
Attendu : aucun bloc de règles imposé, tout lisible en 320/390 px, 4 langues.

Classement : **Bloquant pour le challenge S52** (P0 demandé par le propriétaire) ; reste « Après lancement » pour le MVP.

### Choix techniques faits seul
- Case à cocher remplacée par un consentement implicite affiché (« Créer ou rejoindre = accepter les règles »),
  forme compacte autorisée par le commentaire ; le serveur exige toujours l'acceptation.
- Onglets plutôt que classement en bas : accès en un toucher sans allonger la fenêtre.
- Couleur secondaire locale à la fenêtre (pas de changement du `--muted` global pour ne pas toucher d'autres écrans).

### Décisions demandées au propriétaire
Aucune nouvelle. Les 3 questions du 18/12 (début du concours S52, délai après exclusion subie, part d'un seul membre
éligible) restent ouvertes, sans effet sur cette livraison.

### Changelog joueur / Bientôt
Entrée `2026-12-19-compagnies-ecran-simplifie` (fix, minor, inscrits). Pas d'annonce Bientôt : la fonctionnalité
est déjà active (annonce d'origine livrée le 18/12).

### Reste à faire
Recette création/invitation réelle par le propriétaire (non encore validée selon son commentaire).

## Session du 18/12/2026 (DIGORCH) — pilote Compagnies / duos de mineurs (GO du 17/12)

Réponse aux commentaires du propriétaire du 17/12/2026 :
- https://github.com/ReC82/Dig/issues/82#issuecomment-7813750346 (cadrage complémentaire : duos, parrainage, guildes futures) ;
- https://github.com/ReC82/Dig/issues/82#issuecomment-7813916847 — **GO : implémenter et activer le pilote bêta
  Compagnies / duos de mineurs pour le concours de la semaine du 21 au 27 décembre**, pour tous les inscrits (#139).

### 1. État réel

**Déployé en production (SHA `9f68b85`) et actif pour tous les joueurs inscrits — en attente de recette.**
Intégré dans `develop` (`9f68b85`, branche `feature/82-compagnies-duos`). Classement : **Après lancement** (fonction
sociale, pas un prérequis du MVP), mais **à livrer avant lundi 21/12** pour le concours.

Calendrier vérifié : la saison 52 n'existe pas encore en base ; la rotation automatique l'ouvrira le
**21/12/2026 00:00 UTC = 01:00 Bruxelles** et la fermera le **27/12 23:59:59 UTC = 28/12 00:59:59 Bruxelles**
(convention de toutes les saisons depuis #16). Le score des compagnies suit exactement la saison : le concours
commence donc à 01:00 (Bruxelles) et non 00:00 ; les blocs de 00:00–01:00 comptent encore pour la saison 51.
Je n'ai pas modifié le calendrier des saisons (règle compétitive existante).

### 2. Ce qui est livré

**Serveur** — `server/companies.js` (nouveau), `server/companyRoutes.js` (nouveau), crochet dans
`server/seasons.js` (`syncPlayerRanking`), branchement `server/index.js`, limiteur `server/rateLimits.js`.
- Tables en **ajout seul** (`companies`, `company_members`, `company_invites`, `company_cursor`,
  `company_contrib`, `company_season`, `company_results`, `company_freeze`, `company_log` en ajout seul par
  déclencheurs). Aucune table existante modifiée ; le classement individuel est seulement **lu**.
- **Exactement 2 membres** ; un seul siège libre ; un joueur dans une seule compagnie (index unique) ; tout
  passe par des transactions (concurrence : le second arrivant sur un lien est refusé).
- **Création / invitation par pseudo ou par lien / acceptation** ; case « J'ai lu et j'accepte les règles »
  obligatoire (vérifiée par le serveur) ; accès immédiat **sans village** ; le lien de compagnie
  (`/?compagnie=<jeton>`) n'est **pas** un parrainage (#99 inchangé).
- **Score saisonnier** = blocs manuels validés par le serveur (même définition que le classement #73/#118)
  **pendant l'appartenance** : repère posé à l'arrivée (aucun transfert antérieur), crédit à chaque sauvegarde
  contrôlée, plus haut niveau atteint seulement (une correction à la baisse ne retire rien et n'est pas recomptée).
  Blocs gelés par l'anti-bot = non crédités.
- **Départ** volontaire à tout moment ; le fondateur partant transmet son rôle ; dernier membre parti =
  compagnie **dissoute** (identité, score et journal conservés). **Contributions conservées** par la compagnie
  d'origine. **Délai 24 h** avant de rejoindre/créer une autre compagnie.
- **Exclusion** par le fondateur seulement quand le partenaire a **48 h** d'appartenance, et jamais pendant le
  verrouillage. **1 remplacement par saison** ; **aucun remplacement pendant les 48 dernières heures**.
- **Palmarès figé à la clôture** (une seule fois, jamais recalculé) : membre éligible = présent à la clôture,
  ancienneté ≥ 48 h, part ≥ 10 % du score de sa compagnie. Égalités : la compagnie qui a atteint son score en
  premier passe devant, puis la plus ancienne.
- **Anomalies** (aucune sanction automatique) : même empreinte d'adresse IP (hachée, jamais l'adresse),
  compte créé < 48 h avant l'arrivée, vérification/suspension anti-bot, départ pendant le verrouillage,
  remplacement.
- Drapeau `companies_mode` OFF par défaut ; **décision du propriétaire** `issue82-companies-pilot-on-2026-12-17`
  appliquée une seule fois au démarrage (`admin_config_decisions`) → ON ; un OFF ultérieur du panel n'est jamais
  écrasé.

**Joueur** — `public/js/companies.js`, `public/css/companies.css` : bouton **👥 Duo** sous ⚔️ Duels, fenêtre
avec règles (dépliées avant toute inscription), invitations reçues, lien reçu, création, ma compagnie (membres,
blocs, part, conditions ✓/…/✗ du palmarès, invitations envoyées, lien à copier, exclusion, départ confirmé,
journal), classement de la saison (top 20, pseudos + blocs) et dernier palmarès. FR/EN/NL/ES. **Aucun montant
ni récompense affiché** : le jeu parle de « palmarès ». Les conditions d'éligibilité des autres compagnies ne
sont pas exposées.

**Panel** — rubrique **👥 Compagnies (duos)** (`public/admin/companies-admin.js`) : mode, 7 paramètres
provisoires (ancienneté, part min., délai, remplacements, verrouillage, exclusion, validité d'invitation),
classement provisoire avec **éligibilité au concours privé** par membre et anomalies, palmarès figés, liste des
compagnies avec **Renommer** / **Retirer un membre**, journal. Documenté dans `docs/admin-navigation.md`.

**Changelog joueur** : `server/content/changelog/2026-12-18-compagnies-duos.json` (feature, major, inscrits).
**Onglet Bientôt** : aucune annonce n'existait pour cette fonctionnalité, livrée et activée directement → rien à
ajouter ni à archiver.

### 3. Tests

- `test/companies-82.test.js` (8 tests) : drapeau et décision unique, création/règles/nom, invitations,
  2 membres, crédit pendant l'appartenance seulement, plus haut niveau, départ/délai/dissolution, exclusion 48 h,
  remplacement 1/saison, verrouillage 48 h, lien unique/expiration, concurrence, palmarès figé/égalités/≥ 10 %/
  jamais recalculé, anomalies, journal en ajout seul.
- `test/companies-http-82.test.js` (2 tests) : routes OFF (404/401), parcours complet par HTTP dont **crédit
  par la vraie route `/api/me/save`**, départ, vue admin, renommage ; interface (4 langues, aucun montant, panel).
- Essai navigateur (serveur de test port 3101, base jetable) : lien d'invitation → fenêtre ouverte sur
  l'invitation ; vue fondateur 1280×900 et 390×844 lisibles.
- `npm test` : branche 1605/1607 au premier passage (2 tests du panel : rubrique non documentée, bouton
  Rafraîchir hors composant commun → corrigés), puis **develop fusionné 1607/1607 sans fichier de clé IA**
  (`HOME=$(mktemp -d)`), **release 9f68b85 1607/1607**. `check-player-changelog` : 55 entrées valides.
- GitHub Actions : voir le commentaire du ticket (statut relevé après le push).

### 3 bis. Déploiement

- SHA déployé : **`9f68b85`** (avance rapide de `main` depuis `b3e1852`), `scripts/deploy.sh` de la release :
  sauvegarde vérifiée `~/backups/dig/dig-20261218-035207-pre-deploy-9f68b85.sqlite`, santé + version OK.
- Copie de la base de production : démarrage de la release, empreintes de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; seules les
  tables `companies`/`company_*` ajoutées ; décision `off → on` appliquée ; copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+9f68b85` ;
  journal sans erreur (« Décision issue82-companies-pilot-on-2026-12-17 appliquée (off → on) ») ;
  `quick_check` ok ; `companies_mode = on` ; seules différences avec la sauvegarde : la partie en cours d'un
  joueur (révision de sauvegarde +1, blocs inchangés) = progression, aucune perte.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep b3e1852` + redémarrage (tables ajoutées ignorées par
  l'ancien code), ou simplement **Mode OFF** dans le panel (bouton caché, aucun crédit).

### 3 ter. Test fonctionnel à faire par le propriétaire (avant lundi)

1. Ouvre le jeu connecté : un bouton **👥 Duo** apparaît sous **⚔️ Duels** à gauche du bloc.
2. Ouvre-le : les règles sont dépliées ; coche « J'ai lu… », crée une compagnie (ex. « Test Lody »).
3. Clique **Créer un lien d'invitation**, copie-le, ouvre-le avec un 2ᵉ compte (autre navigateur) : la
   fenêtre s'ouvre sur l'invitation ; coche les règles et **Rejoindre**. Attendu : 2 membres des deux côtés.
4. Casse quelques blocs à la main avec chaque compte, attends ~10 s, rouvre 👥 : chaque membre voit ses blocs,
   sa part en % et le score ; la compagnie apparaît au classement. Ton classement individuel est inchangé.
5. Panel → **👥 Compagnies (duos)** : classement provisoire, colonne éligibilité, anomalies (même IP attendue
   si tu testes depuis le même réseau), journal, paramètres.
6. Avec le 2ᵉ compte, **Quitter la compagnie** : ses blocs restent dans « Anciens membres » ; il ne peut pas en
   rejoindre une autre avant 24 h.
Remarque : les compagnies créées maintenant ont aussi un classement pour la saison 51 (figé dimanche soir) ;
le concours = saison 52 (palmarès figé à la clôture du 28/12 00:59 Bruxelles, panel → Palmarès figés).

### 4. Choix faits seul

1. Score et concours **alignés sur la saison** (01:00 Bruxelles) plutôt qu'une fenêtre séparée 00:00 : une seule
   vérité, même définition de « bloc validé » que le classement individuel.
2. « Exclusion fondateur après 48 h d'appartenance » lu comme : le **partenaire** doit avoir 48 h dans la
   compagnie. Exclusion aussi interdite pendant le verrouillage (sinon un fondateur pourrait écarter son
   partenaire juste avant la clôture).
3. « Remplacement » = toute arrivée d'un partenaire après le premier partenaire de la compagnie ; une
   **première formation** reste possible en fin de saison (sans ancienneté suffisante pour le palmarès).
4. Le délai de 24 h s'applique aussi après une exclusion ou un retrait par la modération (anti allers-retours).
5. Éligibilité **par membre** (le propriétaire paie à la main) ; une compagnie incomplète reste au classement
   général, marquée « incomplète ».
6. Anti-multicompte : signalement seulement (IP hachée, compte récent, anti-bot), aucune exclusion
   automatique ; la règle des 10 % empêche un compte passif de profiter du travail d'un autre.
7. Noms : 3–24 caractères, liste courte de mots réservés/grossiers, nom unique parmi les compagnies actives ;
   modération par « Renommer ».

### 5. Décisions demandées au propriétaire

Aucune décision bloquante. Points à confirmer si tu le souhaites (paramètres réglables dans le panel) :
1. Concours à partir de **01:00 Bruxelles** (début réel de la saison 52) — OK, ou faut-il exceptionnellement
   compter dès 00:00 ? (recommandé : garder la saison).
2. Le délai de 24 h aussi après une exclusion subie — OK ? (recommandé : oui).
3. Après la clôture, l'éligibilité au concours privé se lit dans le panel (Palmarès figés) : les deux membres
   du duo vainqueur doivent-ils être éligibles tous les deux pour la part « duo » ? (recommandé : chaque membre
   éligible reçoit sa part, comme aujourd'hui).

### 6. Restant / limites

- Les blocs cassés pendant l'appartenance mais synchronisés après un départ ne sont pas comptés (la sauvegarde
  arrive en général toutes les quelques secondes).
- Le popup de lancement des duels PvP peut s'afficher par-dessus la fenêtre d'invitation pour un nouveau
  joueur (il suffit de le fermer) — signalé, non modifié (hors périmètre).
- Hors périmètre (futur) : vraies guildes conditionnées au village/maison, bâtiment dédié, stock commun,
  bonus collectifs, objectifs coopératifs hors podium.

## Session du 07/12/2026 (DIGORCH)

Réponse aux deux commentaires du propriétaire du 07/12 :
- https://github.com/ReC82/Dig/issues/82#issuecomment-7480208700 — vision confirmée : des monuments
  historiques bâtis par la communauté avec les ressources réellement récoltées (inventaire #52) ;
  utilité des monuments encore indéterminée ; rien d'imposé (équipes obligatoires, bonus, recettes,
  classement, dépenses, règles de contribution) avant le cadrage ;
- https://github.com/ReC82/Dig/issues/82#issuecomment-7480269135 — approfondir les équipes et un
  **classement des équipes qui ont le plus contribué à chaque monument** ; liste précise des points à
  étudier (repris un par un au § 3) ; « cadrage à développer, pas d'implémentation/activation ni
  annonce publique supplémentaire sans demande explicite ».

### 1. État réel

**Étude écrite seulement, intégrée dans `develop`, non déployée : aucun changement du jeu.** Aucun
code, aucune table, aucun réglage, aucune annonce. Rien à tester en jeu. Pas d'entrée de changelog
joueur (`Changelog-joueur: aucun (étude, aucun changement visible)`).

Classement : **Après lancement.** Dépendance : **#52** (le crédit réel de l'inventaire n'existe pas
encore ; ses décisions 1–4 sont en attente). Aucun monument n'est possible avant.

### 2. Rappel des contraintes posées par le propriétaire

- Dig reste **pleinement jouable en solo et gratuitement** ; les équipes ne sont jamais obligatoires.
- **Classement individuel saisonnier indépendant** : ni les dons ni les équipes n'y entrent.
- Contributions **volontaires et explicites** depuis l'inventaire #52, jamais prélevées d'office ;
  aucune monnaie (pièces, gemmes, fragments) dans les monuments.
- **Aucun bonus compétitif, récompense, recette, règle de score ni taille d'équipe validés** : ce
  document propose, il ne décide pas.
- Podium **honorifique** seulement.

### 3. Proposition, point par point

#### 3.1 Un monument commun à toutes les équipes

Un seul chantier actif à la fois (ex. fictif : « Le Phare de la mine »), visible par tous les joueurs.
Il se construit en **phases** (fondations, structure, finitions…) ; chaque phase a une **recette** :
liste de matériaux et quantités nécessaires. La phase suivante s'ouvre quand la précédente est
complète. Le monument achevé reste exposé (galerie des monuments) avec son historique.

Pourquoi un seul chantier commun : la communauté est encore petite ; plusieurs chantiers
dilueraient les dons et retarderaient tout achèvement. Les équipes se mesurent sur **le même**
monument, ce qui rend leur classement lisible.

#### 3.2 Contributions individuelles volontaires depuis #52

- Le joueur ouvre le chantier, choisit un matériau dont la ligne n'est pas encore complète, une
  quantité (≤ son stock, ≤ le reste nécessaire), et confirme. Le don est **définitif** (pas de reprise).
- Le serveur, dans **une seule transaction** : vérifie le mode, le stock et le reste nécessaire, débite
  `player_resources` (journal `resource_ledger` de #52, motif `monument`), enregistre la
  contribution, met à jour la progression. Le surplus au-delà du besoin est **refusé** (message
  « Cette ligne est complète »), donc personne ne « gonfle » une ligne déjà finie.
- Pendant un défi ou une suspension anti-bot (#25) : dons refusés, comme le classement est gelé.

#### 3.3 Agrégation par équipe au moment du don

Chaque contribution enregistre **l'équipe du joueur à l'instant du don** (`team_id_at_gift`, ou vide
si le joueur n'a pas d'équipe). Le total d'une équipe = somme de ses contributions. Conséquences :
- quitter une équipe **n'emporte pas** ses dons : ils restent à l'équipe pour laquelle ils ont été
  faits ; la nouvelle équipe ne reçoit que les dons futurs ;
- aucune réécriture rétroactive ; le classement se recalcule à tout moment depuis le journal.

#### 3.4 Classement par monument et historique à l'achèvement

- Pendant le chantier : classement provisoire des équipes sur ce monument + progression globale.
- À l'achèvement : **instantané figé** (comme le classement saisonnier figé #29) : podium des équipes,
  meilleurs bâtisseurs individuels, date, recette. Il alimente la galerie « Monuments achevés ».
- Un nouveau monument repart de zéro pour toutes les équipes ; aucun cumul entre monuments.

#### 3.5 Joueurs sans équipe

Ils peuvent **donner normalement** : leurs dons font avancer le monument et apparaissent dans leur
compteur personnel et dans le classement individuel des bâtisseurs du monument. Ils n'entrent pas
dans le classement des équipes (option : une ligne collective « Indépendants » affichée hors
podium, pour montrer leur part). Rejoindre une équipe plus tard ne transfère pas leurs dons passés.

#### 3.6 Score pondéré selon les besoins plutôt que la quantité brute (recommandé)

Chaque ligne de recette reçoit une **part fixe des points de la phase** ; un don vaut sa fraction du
besoin de cette ligne :

> points du don = (quantité donnée ÷ quantité nécessaire de la ligne) × points de la ligne

Exemple fictif — phase de 100 points :

| Ligne | Besoin | Points de la ligne | Don | Points du don |
|---|---|---|---|---|
| Pierre | 6 000 | 40 | 3 000 pierres (équipe A) | 20 |
| Charbon | 1 000 | 20 | 200 charbons (équipe B) | 4 |
| Fer | 800 | 20 | 200 fers (équipe B) | 5 |
| Or | 600 | 20 | 300 ors (équipe C) | 10 |

En quantité brute, A (3 000) écraserait C (300) ; en part du besoin, 300 ors valent la moitié de
3 000 pierres, ce qui reflète que l'or est rare et peu demandé en volume. Avantages :
- la **rareté** est prise en compte **sans table de poids arbitraire** : elle découle des besoins de la
  recette, qui se calibrent sur la production réelle mesurée au #52 ;
- les points totaux d'un monument sont **fixes** (somme des phases) : impossible de gonfler le score
  en donnant au-delà du besoin (refusé, § 3.2) ;
- formule lisible pour les joueurs (« ta part du besoin »).

Alternatives écartées : quantité brute (récompense la pierre en masse) ; poids fixe par matériau
(arbitraire, à recalibrer à chaque changement d'économie).

Calibrage indicatif d'une recette à partir du simulateur #52 (médianes hebdomadaires d'un joueur
« Débutant », crédit par bloc manuel validé : ≈ 170 pierres, 29 charbons, 19 fers, 16 ors) :
`besoin ≈ joueurs actifs × semaines visées × production médiane × part donnée`. Ex. fictif : 20
joueurs, 4 semaines, la moitié donnée → ≈ 6 800 pierres, 1 160 charbons, 760 fers, 640 ors.
Les vraies valeurs se décideront avec les données réelles après l'activation de #52
(`node tools/balance/resource-sim.js`).

#### 3.7 Protection contre le double crédit

- **Clé d'idempotence** envoyée par le navigateur pour chaque don (`gift_key`, contrainte
  `UNIQUE(user_id, gift_key)`) : un double clic ou une requête rejouée ne débite et ne crédite
  qu'une fois (même schéma que les réclamations de missions #83 et le portefeuille #113).
- Débit du stock, ligne de contribution et progression du monument dans la même transaction
  SQLite ; le débit échoue si le stock est insuffisant (contrôle `qty >= ?` dans la requête).
- Un matériau ne peut servir qu'une fois : il quitte l'inventaire au don.
- Test de charge prévu : dons simultanés du même joueur sur deux onglets → un seul succès si le stock
  ne couvre qu'un don.

#### 3.8 Changements d'équipe opportunistes

Risque : rejoindre en fin de chantier l'équipe en tête pour « monter sur le podium », ou faire tourner
un gros donateur entre équipes. Garde-fous proposés (valeurs à décider) :
- dons attribués à l'équipe **au moment du don** et jamais transférés (§ 3.3) ;
- **délai d'intégration** après avoir rejoint une équipe (proposé : 72 h) pendant lequel les dons
  comptent comme « sans équipe » ;
- **limite de changements** (proposé : 2 changements d'équipe par mois) ;
- **gel des adhésions** pendant les dernières 24 h d'une phase finale (optionnel) ;
- journal des adhésions/départs consultable en admin ; comptes liés à une même invitation de
  parrainage (#99) signalés en admin si plusieurs rejoignent et quittent ensemble (pas de sanction
  automatique).

#### 3.9 Volume total contre contribution moyenne (équité petites/grandes équipes)

Deux classements sur chaque monument, affichés côte à côte :
1. **Volume** : points totaux de l'équipe (récompense la mobilisation).
2. **Moyenne** : points totaux ÷ nombre de **membres ayant donné** sur ce monument, avec un plancher
   de 2 (taille minimale d'une équipe). Les membres inactifs ne pénalisent pas leur équipe, et une
   petite équipe très impliquée peut gagner.

Exemple fictif : équipe de 5 (4 donateurs) = 48 points → volume 48, moyenne 12 ; duo (2 donateurs)
= 30 points → volume 30, moyenne 15. La grande équipe gagne le volume, le duo gagne la moyenne.
Une équipe d'une seule personne n'est pas permise (sinon le classement des équipes devient un
classement individuel).

Option écartée pour l'instant : ligues par taille d'équipe (trop peu d'équipes au lancement).

#### 3.10 Affichage

- **Chantier** : image du monument (visuel par phase), barre de progression globale de la phase,
  une puce par ligne de recette (icône du matériau #22, « 3 200 / 6 000 ») ; bouton « Donner ».
- **Mes contributions** : total par matériau, points, rang individuel sur ce monument.
- **Mon équipe** : points de l'équipe, rangs volume et moyenne, contributions par membre (pseudos
  des coéquipiers seulement).
- **Podium honorifique** à l'achèvement : 3 équipes (volume) + 3 équipes (moyenne) + 3 bâtisseurs
  individuels ; mention dans la galerie. Aucune récompense ; un badge honorifique (#38) serait une
  décision à part.
- Format compact K/M (#113), fiche repliée par défaut, téléphone 390 px d'abord.

#### 3.11 Classement individuel saisonnier

Inchangé : aucune lecture des tables d'équipes ou de monuments dans `seasons` ; test automatique
prévu pour le garantir.

### 4. Modèle de données envisagé (ajouts seuls, idempotents, rien de créé aujourd'hui)

- `teams(id, name, created_by, created_at, dissolved_at)` — nom modéré (même filtre que les pseudos).
- `team_members(team_id, user_id, role, joined_at, left_at)` — un seul `left_at IS NULL` par joueur.
- `monuments(id, slug, status draft|active|done, created_at, completed_at)` + `monument_phases(id,
  monument_id, ord, points)` + `monument_recipe(phase_id, resource_id, qty_needed, line_points,
  qty_given)`.
- `monument_contributions(id, monument_id, phase_id, user_id, team_id_at_gift, resource_id, qty,
  points, gift_key, created_at, UNIQUE(user_id, gift_key))`.
- `monument_results(monument_id, kind, rank, team_id|user_id, score)` — instantané à l'achèvement.
- Réglages `teams_mode` et `monuments_mode` : `off` (défaut) / `test` (admins et testeurs) / `on`.

### 5. Découpage proposé (chaque lot = décision séparée du propriétaire)

| Lot | Contenu | Prérequis |
|---|---|---|
| 0 | Crédit réel de l'inventaire #52 | décisions #52 1–4 |
| 1 | Monument commun sans équipes : chantier, dons, progression, bâtisseurs individuels, galerie | lot 0 + recette du 1er monument |
| 2 | Équipes : création, invitation/acceptation, départ, dissolution, délai et limite de changements | décisions Q1–Q2, Q5 |
| 3 | Classements d'équipes par monument (volume + moyenne), podium, historique figé | lots 1–2, Q3, Q6 |
| 4 | Panel admin : recettes, phases, visuels, journaux, simulations | en parallèle des lots 1–3 |

Le lot 1 permet déjà de vérifier l'intérêt des joueurs pour les monuments avant d'investir dans les
équipes.

### 6. Vérifications effectuées

- Lecture complète du ticket, des deux commentaires du 07/12 et du rapport #52 (règle de crédit,
  simulations, conception de l'inventaire) ; aucun code ni base consultés ou modifiés.
- `node scripts/check-player-changelog.js` : 38 entrées valides (aucune ajoutée, étude seulement).
- `npm test` complet sur `develop` fusionné (`1785013`) : **1 421 / 1 421 réussis**.
- **SHA sur `develop` : `1785013`** (branche `docs/82-cadrage-equipes-monuments`, commit `15eed9b`).
- GitHub Actions : voir le commentaire du ticket (`node scripts/ci-status.js 1785013`).
- **Impact sur les données des joueurs : aucun.**

### 7. Déploiement

**Non déployé, volontairement** : seul ce document change ; rien n'est servi aux joueurs. Version en
production inchangée.

### 8. Choix faits seul

- Étude écrite plutôt que prototype : le propriétaire demande un cadrage sans implémentation, et le
  prérequis #52 n'est pas actif.
- Pas de nouveau simulateur : les ordres de grandeur de production existent déjà (#52) ; un
  simulateur de recettes n'a de sens qu'avec les vraies données après activation de #52.
- Aucune annonce publique (l'élément 🔜 n° 56 « Inventaire et monuments historiques » existe déjà).

### 9. Décisions demandées au propriétaire

1. **Nom** : « Équipes » (recommandé, le plus clair), « Guildes », « Confréries » ou autre ?
2. **Taille** : 2 à 5 membres (recommandé pour commencer), 2 à 8, ou autre ?
3. **Score** : part du besoin de la recette (recommandé, § 3.6), poids fixe par matériau, ou quantité
   brute ?
4. **Joueurs sans équipe** : donnent et figurent chez les bâtisseurs individuels, hors classement des
   équipes (recommandé) — avec ou sans ligne « Indépendants » hors podium ?
5. **Changements d'équipe** : dons restés à l'équipe d'origine + délai de 72 h + 2 changements par
   mois (recommandé), ou d'autres valeurs ?
6. **Classements affichés** : volume ET moyenne par donateur (recommandé), ou un seul (lequel) ?
7. **Monuments** : un seul chantier commun permanent à la fois, sans remise à zéro saisonnière
   (recommandé), ou chantiers saisonniers ?
8. **Ordre** : lot 1 (monument sans équipes) dès que #52 est actif, équipes ensuite (recommandé) ?

Aucune réponse n'est urgente : rien ne peut démarrer avant l'activation du crédit #52.

### 10. Éléments restant à réaliser

Tout le développement (lots 0 à 4), après les décisions #52 puis celles ci-dessus ; utilité des
monuments (cosmétique, honorifique, autre) toujours à définir par le propriétaire.
