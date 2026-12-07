# Ticket #120 — Pop-up de découverte des objets de collection hebdomadaire

Lien : https://github.com/ReC82/Dig/issues/120 · Rapport du 07/12/2026 (session DIGORCH)

## État réel

**Déployé en production (SHA `b942079`) — en attente de recette du propriétaire.**

## Résultat

Avant : les souvenirs d'événement mensuels ouvraient la fenêtre de découverte (#56) ; un objet de
collection (hebdomadaire #39, chance croissante, coffre) ne donnait qu'un toast « X trouvé ! ».

Maintenant, toute acquisition **réelle** d'un objet de collection ouvre **la même fenêtre** (`#discovery-modal`) :
- titre selon la rareté (« Nouvel objet de collection ! », « Belle trouvaille ! », puis « Découverte rare / épique / légendaire ! ») ;
- image publiée de l'objet (sinon son emoji), badge de rareté, nom ;
- « Collection : 🎁 Le Chemin de Saint-Nicolas · Saison … » (série + saison si la série est rattachée à une saison) ;
- histoire de l'objet, puis « Rangé dans ta Collection, pour toujours · n/total objets de cette collection » ;
- bouton « Continuer » / Échap, comme pour les événements (un clic à côté ne ferme pas) ; les coups manuels
  sont ignorés pendant l'affichage, le minage reprend à la fermeture.
- Le toast est remplacé par une ligne dans le 📜 Journal du minage.

Découvertes simultanées : file **partagée** avec les souvenirs d'événement — une fenêtre à la fois, aucune
écrasée ; « Encore N découverte(s) à voir » est maintenant tenu à jour même si une découverte arrive alors qu'une
fenêtre est déjà ouverte. Le CAPTCHA anti-bot reste au-dessus (z-index 1150 > 520), inchangé.

Fichiers : `public/js/main.js` (`_queueCollectionDiscovery`, branche « collection » de la file, `handleFindDrop`),
`public/js/collection.js` (`addServerFinds` : image/rareté/série envoyées par le serveur si l'objet manque au
catalogue local), `public/js/i18n.js` (5 textes FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (pilote IT),
`test/collection-discovery-120.test.js` (4 tests), changelog joueur
`server/content/changelog/2026-12-07-fenetre-objet-collection.json` (fix, minor, lien Collection, public tous).

## SHA, branche, procédure de test

- Branche `fix/120-popup-collection-hebdo` (commit `8280eab`), merge `develop` = **`b942079`**.
- `node --test test/collection-discovery-120.test.js test/monthly-events-discovery.test.js` → 11/11.
- `HOME=$(mktemp -d) npm test` (sans clé IA) → 1399/1399 ; `npm test` dans la release `b942079` → 1399/1399.

## Vérifications

- Serveur de test (port 3101, base de test) + Chromium headless 1280×900 et 390×844 : 2 trouvailles d'affilée →
  première fenêtre, « Encore 1 découverte(s) », Continuer → seconde, Continuer → fermé ; aucune erreur JS.
- Production après déploiement : page chargée sans erreur, catalogue v13, fenêtre affichée en aperçu local
  (« La carotte de l'âne », image, « Collection : 🎁 Le Chemin de Saint-Nicolas · Saison 49-2026 ») —
  rien n'a été ajouté à un compte.
- **Non vérifié** : une vraie trouvaille en jeu sur un compte (dépend du hasard) → recette du propriétaire.

Limites / choix :
- Pas d'acquittement serveur pour la collection (contrairement aux souvenirs) : l'objet est unique et
  ajouté dans la sauvegarde au moment du drop ; la fenêtre est montrée une fois par page. Une F5 pendant
  que la fenêtre est ouverte ne la représente pas (l'objet reste acquis et visible dans Collection et le Journal).
- Si la F5 arrive **avant** que la sauvegarde parte, le bloc est rejoué (#35) et l'objet retombe : c'est alors
  une nouvelle acquisition réelle (l'ancienne n'avait pas été enregistrée), donc une fenêtre — jamais deux copies.
- Toutes les collections (y compris les archives / origines) utilisent la fenêtre : un seul chemin `handleFindDrop`.
- Aucune probabilité, aucun prix, aucune récompense modifiés ; aucune migration ; aucune donnée joueur touchée.

## Déploiement

- SHA déployé **`b942079`** (précédent `0aaf1d0`), via `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261207-123411-pre-deploy-b942079.sqlite`.
- Copie de la base prod démarrée en `NODE_ENV=production` (port 3122) : `/health` ok, version `1.0.0+b942079`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+b942079` ;
  journal sans erreur ; `pragma quick_check` = ok ; empreintes identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 0aaf1d0` + `sudo systemctl restart dig` (aucune migration).
- GitHub Actions : voir commentaire du ticket (run `develop` b942079 : success).

### Test fonctionnel à faire par le propriétaire

1. Sur https://dig.lodygames.com (PC puis smartphone), avec ton compte, mine jusqu'à trouver un objet de la
   **collection de la semaine** (onglet 📦 Collection pour voir ce qui manque).
2. Attendu : la fenêtre s'ouvre (image, nom, rareté, « Collection : … · Saison … », histoire, « n/7 objets de
   cette collection »), les clics sur le bloc ne comptent pas pendant l'affichage ; « Continuer » la ferme et
   le minage reprend.
3. Appuie sur F5 : la fenêtre ne revient pas ; l'objet est bien dans Collection et dans 📜 Journal.
4. Si un souvenir d'événement mensuel tombe en même temps : les deux fenêtres se suivent (« Encore 1 découverte(s) »).
5. Change la langue (EN/NL/ES) : textes traduits.

Classement : **Après lancement** (confort/UX, pas bloquant pour le MVP).

## Choix techniques faits seul

- Réutiliser `#discovery-modal` et sa file (`_discQueue`) plutôt qu'un nouveau composant : même fermeture,
  même accessibilité, même blocage des coups manuels, file commune = rien d'écrasé.
- Titres communs/peu communs propres à la collection (« Nouveau souvenir » est le vocabulaire des événements) ;
  rare/épique/légendaire réutilisés tels quels.
- Pas de nouvel état serveur (pas de table, pas d'acquittement) : moins de risque, aucune migration.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Option si souhaité plus tard : représenter la fenêtre après une F5
faite pendant son affichage, via un marqueur « non vu » dans la sauvegarde.)

## Reste à faire

Recette du propriétaire uniquement.
