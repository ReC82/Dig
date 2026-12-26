# Ticket #191 — [P2][Village] Incubateurs : jauge sur la carte et signalement de l'œuf prêt

https://github.com/ReC82/Dig/issues/191 · Session DIGORCH du 26/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`51e2d5a`, 26/12/2026 21:36), en attente de ta recette.**
Classement : **Après lancement**.

## Résultat
**Sur la carte du village**, chaque incubateur occupé (ordinaire et événementiel) porte une petite jauge :

| État | Affichage |
|---|---|
| Vide, ou œuf resté dans l'inventaire | rien |
| Incubation en cours | barre jaune, au % réel |
| Chaleur ou caresse manquante | barre orange au % réel, et **!** |
| Prêt à éclore | barre verte pleine, et **✓**, jusqu'à l'éclosion |

**Dans la cloche**, un avis « Ton œuf est prêt à éclore » nomme l'incubateur. Le toucher ouvre directement son écran.

- Il y a un seul avis par incubation, même si l'œuf est devenu prêt hors ligne ou si tu changes d'appareil.
- Une fois lu, l'avis ne compte plus dans la pastille. Il reste dans la cloche, et le ✓ reste sur la carte, jusqu'à l'éclosion.
- Aucune fenêtre imposée, aucun e-mail, aucune notification du téléphone.

Durées, coûts, chaleur, soins et éclosion volontaire sont inchangés.

![En cours et en pause (320), prêt (390), prêt dézoomé, cloche](img/2026-12-26_ticket-191-jauges.webp)

## Pourquoi tu n'as reçu aucune notification
Elle n'existait pas. La cloche ne montrait que des annonces communes à tous. L'historique personnel n'enregistre, dans le navigateur,
que les messages déjà affichés à l'écran. Rien ne surveillait la fin d'une incubation.

## Fonctionnement
- **Le serveur décide seul que l'œuf est prêt.** Entre deux lectures, l'écran fait avancer la jauge jusqu'à 99 % au plus, puis redemande l'état.
- **Peu d'appels** : la carte est relue à un changement d'état, au retour dans l'onglet et toutes les 2 minutes (soin fait sur un autre appareil).
  Mesuré : 2 appels en 20 secondes, transition comprise.
- **L'avis est calculé à partir de l'incubation en cours** : un œuf déjà prêt avant la livraison est signalé, un œuf déjà éclos jamais.
- **Base** : une colonne ajoutée, `creature_incubations.ready_read_at` (avis lu). Aucune donnée existante modifiée.
- **La jauge est un composant réutilisable** (`_drawGauge`) pour d'autres bâtiments. Aucun autre bâtiment n'a été modifié.

Fichiers : `server/creatures.js`, `server/news.js`, `server/village.js`, `server/index.js`, `public/js/village.js`,
`public/js/villageGrid.js`, `public/js/news.js`, `public/js/creatures.js`, `public/js/main.js`, textes et styles.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 292/292 fichiers, 2245/2245 verts en 14 min 43 s (arbre `43b375057127`). Preuve réutilisée pour
  `develop` et la release, au contenu identique.
- **Un premier passage était rouge** (2244/2245) : j'avais modifié à la main le fichier italien, qui est généré. Corrigé à la source,
  puis suite complète relancée. Rien n'avait été poussé sur `develop`.
- **GitHub Actions** : branche `d2ed57e` success (https://github.com/ReC82/Dig/actions/runs/52003108258) ; develop `51e2d5a` success
  (https://github.com/ReC82/Dig/actions/runs/52004872201) ; main `51e2d5a` : success (https://github.com/ReC82/Dig/actions/runs/52005150072).
- **Parcours Chromium** : 26/26. États de la jauge, fin d'incubation carte ouverte, toucher et appui long sur le bâtiment, second appareil,
  avis vers le bon incubateur, éclosion, avis en 4 langues.
- **Non vérifié** : téléphone réel, et pincement pour zoomer (le zoom a été contrôlé par les boutons de la carte).

Pour rejouer : `node --test test/incubator-gauge-191.test.js` ; parcours : en-tête de `test/e2e/incubator-gauge-191.e2e.js`.

## Déploiement
- Branche `feature/191-jauge-incubateurs`, SHA `develop` et déployé : **`51e2d5a`**. Version servie : `1.0.0+51e2d5a` sur les deux domaines.
- Copie de la base de production démarrée sur la release : données identiques avant et après.
- Après déploiement : contrôle de la base correct, aucune erreur au journal, données joueurs identiques à la sauvegarde.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-213600-pre-deploy-51e2d5a.sqlite`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2e43d6b` puis `sudo systemctl restart dig` (la colonne ajoutée ne gêne pas l'ancien code).

## Test à faire dans le jeu (2 min, puis à la fin d'une incubation)
1. Recharger la page (Ctrl+F5), puis ouvrir Village avec un œuf en incubation : la jauge est au bas de l'incubateur.
2. Toucher l'incubateur et comparer le % affiché : c'est le même.
3. Quand l'œuf est prêt : pastille sur la cloche, avis en haut du panneau. Le toucher ouvre le bon incubateur.
4. Revenir à la carte sans faire éclore : le ✓ est toujours là. Faire éclore : le ✓ et l'avis disparaissent.

## Choix faits seul
- **Jauge et pastille à l'intérieur du bâtiment** : elles ne peuvent pas couvrir un voisin. Leur taille à l'écran est bornée, donc lisible à tout zoom.
- **Avis dans la cloche, pas dans le Journal de minage** : le Journal est propre à chaque navigateur, il ne suivrait pas d'un appareil à l'autre.
- **Pastille de la cloche** : elle s'allume à la fin prévue si le jeu est ouvert. Au pire, 10 minutes plus tard, si le soin vient d'un autre appareil.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Suivi
- **Changelog joueur** : `2026-12-26-incubateurs-jauge-carte` (nouveauté, mineure).
- **Onglet Bientôt** : rien, livré directement actif. **Drapeaux** : aucun touché (31 lignes, 0 restreinte, avant comme après).
- **API IA** : aucun appel IA ; l'avis réutilise les illustrations des incubateurs.
- **Recette UX** : captures relues à 320, 390 et PC ; pas de débordement, états distincts par la forme et pas seulement la couleur, texte équivalent
  pour lecteurs d'écran, aucune animation ajoutée (U13, U14 tenus).
- **Repéré, non corrigé** : le contrôle du changelog refuse « prêt » et « prévient », pris pour le sigle « PR » à cause de l'accent
  (`FORBIDDEN`, `server/whatsNew.js`). J'ai reformulé le texte.
- **Nettoyage** : dossier de session (22,7 Mo), base de test (6,3 Mo) et dossier de release supprimés, dossier de travail du ticket retiré ; branche conservée. Aucun échec.
- **Reste à faire** : rien dans ce ticket.
