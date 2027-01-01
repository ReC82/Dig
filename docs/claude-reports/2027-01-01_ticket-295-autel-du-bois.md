# #295 — Autels des artisans : Autel du bois, accélérer la Scierie en pièces

Ticket : https://github.com/ReC82/Dig/issues/295 · Session DIGORCH du 01/01/2027 · Classement : après lancement

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous), `f47f6e7` (01/01/2027 20:50, heure de Bruxelles) — en attente de recette**

Déjà livré : rien (premier passage) → Cette session : un Autel du bois à construire, puis, pendant une fabrication de la Scierie, deux boutons pour retirer la moitié du temps restant ou finir tout de suite, contre beaucoup de pièces.

## 2. Essai à faire dans le vrai jeu

1. Village → 🔨 Bâtiments → Artisanat → **Autel du bois** → Construire (1 case). Coût réel : 1 000 000 pièces, 20 bois, 5 minerais d'or, immédiat. Une Scierie est nécessaire.
2. Village → **Scierie** → lancer 5 planches (10 bois, 50 min).
3. Sous le compte à rebours, « Accélérer avec l'autel » : **Moitié du temps** (225 000) ou **Finir maintenant** (350 000). Le prix et le temps gagné sont dans le bouton et dans la fenêtre de confirmation.
4. Confirmer : le temps restant baisse, les pièces sont débitées une fois, puis « Récupérer » donne 5 planches comme d'habitude.

À savoir : les pièces repartent de zéro au reset de saison du 04/01 ; l'autel, lui, est permanent.

## 3. Ce qui a changé

- **Bâtiment** `autel_bois`, 1×1, un seul par village, catégorie Artisanat. La Scierie fonctionne exactement comme avant sans lui, et aucune recette du jeu ne le demande.
- **Accélération** des planches et de la carriole. La carriole a été vérifiée compatible : même file, même échéance, même récupération.
- **Écran de l'autel** : tarif, fabrication en cours, accès à la Scierie, cinq dernières accélérations, règles repliées.
- **Panel** → Mon village → Niveaux & forge → « Autels des artisans » : forfait, prix par minute, fabrications ouvertes, usage et historique. Barème versionné et journalisé.
- Fichiers principaux : `server/altars.js`, `public/js/altar.js`, `server/sawmill.js`, `server/village.js`, `public/js/village.js`, `public/admin/altars-admin.js`.

## 4. Barème retenu

Celui du ticket, sans changement : 100 000 + 5 000 par minute réellement gagnée, arrondie au-dessus.

| Fabrication | Durée | Moitié | Fin immédiate | Moitié puis fin |
|---|---|---|---|---|
| 1 planche | 10 min | 125 000 | 150 000 | 250 000 |
| 5 planches | 50 min | 225 000 | 350 000 | 450 000 |
| Carriole | 15 min | 140 000 | 175 000 | 280 000 |

Dépense simulée en finissant aussitôt des lots de 5 planches, pour un solde de 35 M :

| Lots par semaine | Bois | Temps gagné | Pièces | Part du solde |
|---|---|---|---|---|
| 3 | 30 | 2 h 30 | 1,05 M | 3 % |
| 7 | 70 | 5 h 50 | 2,45 M | 7 % |
| 14 | 140 | 11 h 40 | 4,9 M | 14 % |
| 28 | 280 | 23 h 20 | 9,8 M | 28 % |

- **Joueur avancé (35 M)** : l'autel puis 97 lots complets au maximum. C'est le bois qui limite avant les pièces : 97 lots demandent 970 bois.
- **Joueur débutant** : rien ne change, ni prix, ni durée. À 5 000 pièces il ne peut pas acheter l'autel, et rien ne le lui demande.
- **Avec #276 et #288** : l'autel ne crée ni pierre, ni charbon, ni fer. Il absorbe des pièces et du temps d'attente, pas la pénurie de matériaux. Ses matériaux évitent volontairement pierre, charbon et argile.
- L'usage réel reste à mesurer : le tableau est une simulation, le panel donne désormais les vrais chiffres.

## 5. Avantage compétitif : vérifié

- Les planches servent à la maison, aux parcelles, au puits et à une sacoche. Aucune branche de la Forge (dégâts, rendement), aucun classement ni duel n'en demande.
- **Une exclusion ajoutée** : la quête hebdomadaire « fabrications » comptait les lots de la Scierie. Un lot accéléré n'y compte plus, et les règles de l'autel le disent. Sans cela, des pièces auraient acheté une récompense de quête.
- Effet indirect assumé : agrandir son village un peu plus vite.

## 6. Sûreté

- Tout est décidé par le serveur, à son heure, dans une seule transaction : autel posé, lot, temps restant, prix, solde.
- Le joueur ne paie jamais plus que le prix affiché. Si du temps passe avant de confirmer, il paie moins.
- Lot fini, déjà récupéré, déjà raccourci ailleurs, tarif modifié, solde insuffisant : refus, rien n'est débité.
- Double tap, requête rejouée, deux appareils : un seul débit.
- Données : une table de réglages et une colonne ajoutées, une ligne au catalogue. Aucune donnée de joueur réécrite.

## 7. Vérifications

- **Tests locaux** : profil CRITIQUE, 409/409 fichiers, 3282/3282 verts, 23 min 12 s. Preuve sur l'arbre `3621f8ac2c63`, réutilisée telle quelle pour `develop` et la release.
- **GitHub Actions** : branche [success](https://github.com/ReC82/Dig/actions/runs/53187543802), `develop` [success](https://github.com/ReC82/Dig/actions/runs/53190330111), `main` [success](https://github.com/ReC82/Dig/actions/runs/53190598847).
- **Nouveau fichier de tests** `test/altars-295.test.js`, 10 tests : sans autel, autel posé, solde insuffisant, moitié, fin, moitié puis fin, requête rejouée, deux appareils, lot fini pendant la confirmation, prix changé, récupération unique, aucune autre table touchée, réglages, arrêt.
- **Navigateur** (serveur de test) : 79 contrôles, 0 échec, en 4 formats et au panel : achat, accélérations, double tap, retour sur l'écran, historique. Rejoué avant le dernier changement de recette (planches retirées du prix de l'autel) ; ce changement est couvert par les tests serveur.
- **Non vérifié** : téléphone réel, et accélération dans le vrai compte (aucune action faite à la place du joueur).

## 8. Déploiement

- SHA déployé et servi : `f47f6e7` sur les deux domaines (200), image et script servis, journal sans erreur, `quick_check` ok.
- Copie de la base avant déploiement : empreintes de 11 tables identiques avant et après démarrage.
- Sauvegarde vérifiée : `dig-20270101-205040-pre-deploy-f47f6e7.sqlite`. Comptes, parties, classements, bâtiments et fabrications : mêmes totaux avant et après.
- Version précédente : `c953469`.

**Retour arrière** : d'abord drapeau `altars` sur OFF dans le panel (autels, lots et historique conservés), ensuite seulement le code si nécessaire.

## 9. Recette UX

- Captures réelles 320 FR, 320 NL (568 px de haut), 390 ES et PC EN relues. Boutons visibles sans défiler, aucun texte coupé, aucun défilement horizontal, cibles de 44 px au moins.
- U2, U15, U16 tenus : ni mot « bêta » ni « test », règles derrière ⓘ. U13 : illustration originale, aucun placeholder. U14 : halo court sur l'autel après une accélération, supprimé si l'appareil demande moins d'animations.
- Corrigé au passage : le titre « Scierie » était coupé à 320 px avec un gros solde.

## 10. API IA

1 image (`altar-wood-1`, `gpt-image-2.5-sunburst`), gardée au premier essai, environ 0,08 USD estimé. Journal propre au lot (`autels-295.jsonl`) : celui de « village-149 » avait atteint son plafond de 3 USD, qui reste inchangé. Aucun texte généré par IA.

## 11. Annonces et drapeaux

- Changelog joueur : `2027-01-01-autel-du-bois` (nouveauté). Bientôt : aucune annonce, la fonction est livrée active.
- Drapeau : `altars` absent → ouvert à tous les inscrits. Point « nouveau » ajouté pour les joueurs qui ont une Scierie.
- Audit des drapeaux : 99 lignes, 1 restreinte (magie du mineur, exception documentée), 0 à examiner. `altars` : ouvert à tous.

## 12. Choix faits seul

- **Matériaux de l'autel** : 20 bois et 5 minerais d'or. Une première version demandait des planches ; retirée, car le prix d'un bâtiment du jeu ne demande jamais d'objet fabriqué.
- **Moitié du temps** masquée sous 2 minutes restantes : elle coûterait 105 000 pièces pour quelques secondes.
- **Construction immédiate**, comme les autres ateliers.

## 13. Décisions demandées

Aucune décision utilisateur nécessaire. Autels suivants documentés sans être développés (`docs/OPERATIONS.md`) : braises, essences, engrenages. Point à trancher le jour venu : les lingots et les potions servent au minage, donc un autel sur ces métiers toucherait à la compétition.

## 14. Reste à réaliser

Rien dans ce ticket.

## 15. Nettoyage

**Nettoyage fin de ticket #295** : 5 élément(s) supprimé(s) (905.1 Mo) · libre 16.93 Go → 17.81 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-295-L64Gpq (30.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-295/server/data/test-trial-hub-269-1094220.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-295/server/data/test-trial-hub-269-1107729.sqlite (968 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-f47f6e7 (436.3 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-295 (436.3 Mo)
