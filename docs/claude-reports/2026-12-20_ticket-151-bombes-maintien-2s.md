# Ticket #151 — [P1][UX] Bombes — maintien 2 secondes et progression visible sur le minerai

Lien : https://github.com/ReC82/Dig/issues/151 — session DIGORCH du 20/12/2026.

## 1. État réel

**Déployé en production (SHA `e4f9fd4`) — en attente de recette du propriétaire.**

## 2. Résultat et changements

Comportement visible (comptes inscrits, bombes publiques depuis #146) :

- Le maintien de l'icône 💣 à côté du bloc passe de **3 à 2 secondes**, souris, toucher et Espace/Entrée.
- La progression s'affiche **sur le bloc lui-même** : un remplissage orangé semi-transparent monte de bas en haut,
  avec une ligne lumineuse au niveau atteint ; le bord du bloc s'allume. L'illustration reste visible à travers, et
  les PV (barre et texte sous le bloc) ne sont jamais recouverts. L'anneau de l'icône est conservé en indicateur
  secondaire ; les deux sont mis à jour au même tick (même horloge que le minuteur réel du maintien).
- Annulation **immédiate** (calque remis à zéro dans la même frame) si on relâche avant 2 s, si on sort de l'icône,
  si le bloc change (Auto-Dig) ou si la page perd le focus — rien n'est envoyé ni débité.
- Inchangé : une seule explosion par maintien, aucune répétition en prolongeant ; icône grisée cliquable → Boutique
  prépositionnée ; compteur de la bombe compatible la moins puissante ; serveur (#146 : vérification du bloc, débit
  atomique et idempotent ; #150 : écritures signées, reprise sur un autre appareil) **non modifié**.
- Le calque ne capte aucun clic (`pointer-events: none`) : cliquer/toucher le bloc mine toujours normalement.

Fichiers : `public/js/bombs.js` (HOLD_MS 2000, calque `.bomb-hold-fill` créé dans `#block`, textes FR/EN/NL/ES
« 2 s »), `public/css/style.css` (calque, ligne lumineuse, bord du bloc, `prefers-reduced-motion`),
`public/index.html` et `public/js/main.js` (commentaires), tests, changelog joueur.

![Maintien à 1 s sur 390 px : bloc rempli à moitié, PV visibles](img/2026-12-20_ticket-151-maintien-390.png)

## 3. SHA, branche, procédure de test

- Branche `feature/151-bombe-maintien-2s` (commit `54f813b`) ; fusion dans `develop` : **`e4f9fd4`** (déployé).
- Unitaires : `node --test test/bombs-hold-151.test.js test/bombs-146.test.js`.
- Parcours Chromium (serveur de test) :
  `NODE_ENV=test DB_FILE=test-151.sqlite PORT=3101 ADMIN_SECRET=<≥ 32 car.> node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/bombs-hold-151.e2e.js`
  (et `test/e2e/bombs-146.e2e.js`, recalé sur 2 s).

## 4. Vérifications

- **Tests locaux** : `npm test` 1 773/1 773 sur la branche **sans fichier de clé IA** (`HOME=$(mktemp -d)`), et
  1 773/1 773 dans la release `e4f9fd4`.
- **GitHub Actions** : `develop` `e4f9fd4` → success — https://github.com/ReC82/Dig/actions/runs/50585538183
- **Parcours #151** (320×640 et 390×844 tactile CDP réel, 1280×900 souris) : **36/36 OK** — clic de minage
  intact (PV baissent, pas d'explosion, calque inactif non cliquable) ; à 1 s remplissage ≈ 50 % + anneau ≈ 50 % ;
  calque semi-transparent limité au bloc, PV sous le bloc ; relâché à 1,6 s → remis à zéro sous 60 ms, rien débité ;
  maintien continu → requête d'explosion envoyée à ≈ 2,0 s (bloc remplacé ≈ 2,4 s avec l'aller-retour serveur et
  l'animation), une seule explosion malgré 2,5 s de maintien en plus, une bombe débitée ; aucune erreur console.
- **Parcours #146 recalé** : 70 OK, 2 échecs **identiques à l'état d'avant ce ticket** (vérifié en relançant le
  parcours sur `develop` sans mes changements) : contrôle « bouton Confirmer l'achat au style du jeu » (rayon 8 px
  attendu différemment depuis un ticket postérieur) — antérieur, hors périmètre. Un premier passage avait montré un
  échec intermittent du maintien clavier en mobile (focus resté sur `BODY`) ; non reproduit aux deux passages suivants.
- Données joueurs : aucun changement serveur ni migration ; empreintes identiques (voir §5).

### Recette UX (#139)

Captures réelles 320 / 390 / PC revues. Tenu : progression lisible sous le pouce (sur le bloc), illustration visible
(remplissage semi-transparent), PV non masqués, cohérence graphique (orange des bombes, ligne `#fde68a`), aucune
ligne de texte ajoutée, annulation lisible (remise à zéro immédiate), accessibilité conservée (Espace/Entrée,
`aria-label` « maintiens 2 secondes », calque `aria-hidden`, lueur supprimée en `prefers-reduced-motion`). Non
tenu / non vérifié : pas de test sur un vrai téléphone (seulement tactile CDP Chromium) ; aucune illustration
nouvelle nécessaire.

## 5. Déploiement

- SHA déployé **`e4f9fd4`** (précédent `71e66e3`), `main` avancée en avance rapide.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261220-063627-pre-deploy-e4f9fd4.sqlite`.
- Avant : copie de la base de production démarrée avec la release (port 3122) → `/health` ok, `/api/version`
  `1.0.0+e4f9fd4`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques avant/après démarrage ; copie supprimée.
- Après : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+e4f9fd4` ; journal sans erreur ;
  `pragma quick_check` = ok ; empreintes de production identiques à la sauvegarde pré-déploiement ; `bombs.js`
  servi avec `HOLD_MS = 2000`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 71e66e3` + `sudo systemctl restart dig` (aucune
  migration, `package-lock.json` inchangé).

**Test fonctionnel à faire par le propriétaire** (téléphone en portrait, puis PC) :
1. Mine sur un bloc compatible avec une bombe en stock (ex. pierre + bombe de roche).
2. Garde le pouce sur 💣 : le bloc se remplit d'orange de bas en haut, visible malgré le pouce ; à 2 s il explose une
   seule fois (+1 m, matériau, aucune pièce), le stock baisse de 1.
3. Relâche vers 1 s : le remplissage disparaît tout de suite, rien n'est débité.
4. Glisse le doigt hors de l'icône pendant le maintien : annulé.
5. Tape le bloc normalement : il est miné comme avant, aucune explosion.
6. Sans bombe compatible : icône grisée, un toucher ouvre la Boutique.

Classement : **Après lancement** (confort UX, la fonctionnalité marchait déjà).

## 6. Changelog joueur et Bientôt

- Entrée ajoutée : `server/content/changelog/2026-12-20-bombes-maintien-2s.json` (✨ feature, minor, inscrits,
  écran Dig, vignette bombes existante) — publiée automatiquement après 10 min de service.
- Bientôt : aucune annonce à ajouter ni à remplacer (amélioration livrée et active directement ; l'annonce
  `bombes-specialisees` a déjà été remplacée par #146).
- Drapeaux : aucun drapeau modifié (`bombs` déjà public) — audit `beta-flags-audit.js` non requis.

## 7. Choix techniques faits seul

- Calque créé par `bombs.js` **dans** `#block` (enfant positionné `inset: 0`), plutôt qu'un élément frère placé en
  JavaScript : il suit automatiquement la taille, l'arrondi et les animations du bloc, et reste strictement dans le
  bloc (les PV sont en dessous, hors du calque).
- Remplissage par `transform: scaleY(var(--hold))` (pas de reflow), piloté par la même boucle
  `requestAnimationFrame` que l'anneau ; aucune transition CSS pour garantir l'annulation immédiate.
- Calque au-dessus de l'icône du bloc (z-index 2) mais transparent à 45–80 % selon la hauteur : illustration lisible.
- Aucune modification serveur : la durée du maintien est purement client (le serveur n'a jamais vérifié de durée) ;
  les protections #146/#150 restent intactes.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Restant / suites proposées

- Rien pour ce ticket hors recette.
- Signalé (hors périmètre) : le contrôle e2e #146 « bouton Confirmer l'achat au style du jeu » échoue déjà sur
  `develop` (attente à recaler sur le style actuel) ; échec intermittent possible du maintien clavier simulé en mobile
  dans ce même parcours.
