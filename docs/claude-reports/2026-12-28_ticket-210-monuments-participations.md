# Ticket #210 — Monuments : bulle du village, participations et bonus de récolte au centième

**EN LIGNE — BÊTA RÉELLE (tous)** pour la bulle et la page Monuments · **NON EN LIGNE** pour le premier chantier, en brouillon jusqu'à ta validation dans le panel · SHA servi `f7beae1`

- Ticket : [#210](https://github.com/ReC82/Dig/issues/210) — [P2][Monuments V2] · classement : **Après lancement**
- Déjà livré : dons libres, stades illustrés et galerie dans Collection → Inventaire (#132) → Cette session : accès par le village, chantiers à petites participations, monument personnel avec bonus permanent, simulateur dans le panel.

## 1. Résultat

**En ligne pour tous**

- **Bulle Monuments** au centre du bas du village. Un « ! » apparaît seulement si tu peux donner quelque chose ou placer un monument gagné. Elle fonctionne même sans terrain ni maison.
- **Page Monuments** : Chantiers, Mes monuments, Galerie. Retour remonte d'un niveau à la fois, et la carte garde sa position.
- Les onglets Monuments et Galerie quittent Collection → Inventaire. Les anciens liens ouvrent la page du village.
- Les trois Pères Noël gardent leurs dons libres. Rien n'est converti, aucun bonus rétroactif.

**Prêt, en attente de ton ouverture**

- **Participation** : un petit lot par jour (jour belge), payé en entier après confirmation. La recette dépend de ton rang sur ce monument et reste la même pour tous. La fiche montre l'avancement en parts, ton bonus actuel et celui du prochain lot.
- **Monument personnel** : 2×2 cases, gratuit, un seul par joueur, déplaçable et rangeable. Son bonus agit seulement quand il est posé.
- **Bonus** : au moins +0,01 matériau par bloc cassé à la main. Les centièmes s'accumulent dans l'inventaire (« 40,34 »).

![Fiche et confirmation à 390 px, puis parcours complet à 320 px](img/ticket-210/monuments-320-390.png)

Fichiers principaux : `server/monumentParts.js`, `server/harvest.js`, `public/js/monuments.js`, `public/js/village.js`, `public/admin/monuments-admin.js`.

## 2. Test à faire par le propriétaire (5 min)

1. Recharger → Village → toucher la statue au centre du bas → ouvrir un Père Noël → Retour deux fois : tu reviens sur la carte, au même endroit.
2. Admin → 🎅 Monuments → **Calculer** : lire la taille proposée.
3. Sur « Statue du premier mineur », ajuster si besoin (✎ Modifier), puis **🚧 Valider et ouvrir le chantier** → `GO`. **Définitif** : parts, budget et recettes sont figés ensuite.
4. Village → Monuments → Statue du premier mineur → **Participer** → **Donner ce lot** : « 1/1 », reviens demain.

## 3. Pourquoi le chantier n'est pas ouvert d'office

Le ticket demande que l'admin valide le projet et exclut toute ouverture automatique. L'ouverture fige aussi les règles et crée des bonus permanents. Le projet est donc semé en brouillon invisible, avec ses cinq stades illustrés.

## 4. Calculs

- Parts : K = max(1, A, ⌈A × D × r × L⌉). Budget : B = max(100, K) centièmes. Bonus : ⌊B × k / K⌋ centièmes par bloc.

| Joueurs actifs | Parts (5 jours, 60 %) | Budget total | Minimum par participant |
|---|---|---|---|
| 1 | 3 | +1,00 | +0,33 |
| 4 | 12 | +1,00 | +0,08 |
| 20 | 60 | +1,00 | +0,01 |
| 100 | 300 | +3,00, à accepter en toutes lettres | +0,01 |
| 1 000 | 3 000 | +30,00, à accepter en toutes lettres | +0,01 |

- Exemples : 1 part sur 4 = +0,25 ; 1 sur 12 = +0,08 ; 1 sur 100 = +0,01. Avec +0,01, 100 blocs donnent exactement 1 matériau de plus.
- L'option « Garder +1 » coupe 300 parts en 3 sections de 100. Une configuration qui ne garantit pas +0,01 est refusée.
- **Recettes par défaut** : 5 pierres ; puis + 5 charbon ; puis + 5 argile ; puis + 5 grès, palier qui se répète. Ce sont des matériaux de surface, réglables avant l'ouverture.
- Cumul avec la Forge vérifié (1 + 0,2 + 0,1 = 1,3) sur le calcul commun. Le Rendement de la Forge reste un essai gratuit (#204), non activé ici.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 316/316 fichiers, **2442/2442 verts** en 15 min 36 s (arbre `bdc0a63ea826`), preuve réutilisée pour `develop` et la release.
- **Un premier passage avait 3 échecs, tous dus à ce ticket.** Le plus sérieux : le compteur de blocs à la main était placé dans la fonction des bombes. Chaque bombe aurait planté et aucun bonus n'aurait été compté. Corrigé, puis couvert par un test et par de vrais coups de pioche dans le navigateur.
- **Nouveaux tests** : 15 (tailles, refus, verrous, quota et changement de jour, dernière part, droits, pose, récolte, fausses déclarations, isolation du classement).
- **GitHub Actions** : branche `4ecab28` success, suite complète (https://github.com/ReC82/Dig/actions/runs/52188433572) ; `develop` `f7beae1` success (https://github.com/ReC82/Dig/actions/runs/52190233158) ; `main` `f7beae1` success (https://github.com/ReC82/Dig/actions/runs/52190481040).
- **Version servie** : `1.0.0+f7beae1` sur dig.lodygames.com et dig.lodylands.com, réponse 200.
- **Navigateur (Chromium)** : 26 contrôles verts à 320, 390 et PC, en FR, EN, NL et ES : panel, participation, achèvement, pose, rangement, Retour, ancien lien, inventaire, minage réel.
- **Base de production** : copie testée d'abord, puis 12 tables comparées avant et après le déploiement : identiques. `quick_check` ok, aucune erreur au journal.
- **Non vérifié** : un vrai téléphone ; un chantier réel, puisqu'il n'est pas ouvert.

## 6. Sécurité, données et retour arrière

- Participation dans une seule transaction : quota, rang, recette et stock recontrôlés. Un renvoi ne débite pas deux fois. Si deux joueurs visent la dernière part, un seul passe et l'autre n'est pas débité.
- Bonus : le navigateur annonce ses blocs par matériau, le serveur les borne par ses propres compteurs validés. Auto-Dig, bombes, runes, coffres, blocs festifs et expéditions n'en donnent pas. Aucun rattrapage des blocs passés.
- Classement, œufs, pièces et sauvegardes ne sont pas touchés par la récolte (contrôlé table par table).
- Tables ajoutées : `monument_parts`, `monument_rewards`, `inventory_fractions`, `harvest_cursors`, `harvest_settings` ; colonne `monuments.parts`. Rien n'est supprimé.
- **Arrêt d'urgence** : Admin → 🎅 Monuments → « ⏸ Suspendre les bonus de récolte ». Retour arrière du code : `1cd7b01`.

## 7. API IA

6 appels, modèle `gpt-image-2.5-flare`, environ 0,48 USD, aucun échec : cinq stades de la statue et sa version détourée (bulle et village). Lot monuments : 1,68 USD sur 3.

## 8. Recette UX

- **Tenus** : actions avant le premier défilement (U1), aucun badge bêta ni test (U2, U15), pas de défilement horizontal à 320, 390 et PC (U16), confirmation avant don, boutons d'au moins 44 px, noms lus par les lecteurs d'écran, Retour, illustrations dédiées (U13), courte animation après un don, coupée si les animations sont réduites (U14).
- **Limite** : à 320 px, le titre de l'écran du monument posé est coupé (« Statu… ») à cause des trois compteurs, comme pour les autres bâtiments.
- Changelog : `2026-12-28-monuments-village` (accès par le village). Bientôt : `monuments-participations`, à passer en « ✅ Livré » à l'ouverture.
- Drapeaux : aucun changé (`inventory`, `monuments`, `village` déjà publics).

## 9. Limites, suites et nettoyage

- Les bulles Diglings et Inventaire relèvent de #193. La place pour cinq bulles à 320 px est vérifiée par le calcul de largeur, pas avec cinq vraies bulles.
- Le brouillon semé en production propose **12 parts** pour 4 joueurs actifs mesurés, +1,00 au total (+0,08 par part), 20 jours d'ouverture. Avec si peu de joueurs, chaque absence compte.
- Défaut antérieur, non corrigé ici : supprimer dans le panel un compte de test qui a fait un don réel échoue, car les dons réels sont en ajout seul (#132).

**Nettoyage de fin de ticket**

**Nettoyage fin de ticket #210** : 2 élément(s) supprimé(s) (313.4 Mo) · libre 21.69 Go → 22.00 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-210-43ReNX (15.7 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-210 (297.8 Mo)
