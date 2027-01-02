# #296 — Four à charbon : du charbon avec le bois récolté

Ticket : https://github.com/ReC82/Dig/issues/296 · Session DIGORCH du 02/01/2027 · Classement : après lancement

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous), `a81e906` (02/01/2027 11:57, heure de Bruxelles) — en attente de recette**

Déjà livré : la Scierie, ses planches, sa carriole et l'Autel du bois (#281, #295) → Cette session : un four à charbon dans la Scierie, qui change le bois en charbon sans arrêter l'atelier.

## 2. Essai à faire dans le vrai jeu

1. Village → **Scierie** → **Four à charbon**.
2. Choisir ×1, ×5, ×10 ou Max → **Allumer** → confirmer. Coût réel : 3 bois par charbon ; durée réelle : 8 min par charbon.
3. Revenir après 8 min : **Récupérer ×1**. Le reste du lot continue de cuire.
4. Pendant la cuisson, ouvrir **Atelier** et lancer des planches : les deux avancent ensemble.
5. Utiliser ce charbon dans une fonte ou une construction, comme d'habitude.

Sur la carte, le petit four est posé devant la Scierie et fume tant qu'il cuit.

## 3. Chiffres retenus

Proposition du ticket, gardée telle quelle : **3 bois → 1 charbon, 8 min**, jusqu'à 20 par lot.

| Charbon | Bois | Durée | Finir à l'Autel du bois (facultatif) |
|---|---|---|---|
| 1 | 3 | 8 min | 140 000 pièces |
| 5 | 15 | 40 min | 300 000 |
| **10** | **30** | **1 h 20** | **500 000** |
| 20 | 60 | 2 h 40 | 900 000 |

**Comparaison avec les sources actuelles** (journal réel, 7 derniers jours, tous joueurs confondus, presque tout vient d'un seul compte) :

| Charbon | Quantité |
|---|---|
| Miné, Auto-Dig compris | 167 |
| Coffres minés | 50 |
| Autres (runes, missions, épreuves, remboursement) | 57 |
| **Trouvé au total** | **274** |
| **Dépensé** | **340** |
| Possible avec le bois resté inutilisé (493) | environ 164 |

- Le four couvrirait le manque de la semaine, sans remplacer le minage.
- **C'est le bois qui limite, pas le temps.** Le four pourrait faire 180 charbons par jour, mais il faudrait 540 bois. Une semaine de récolte réelle en a rapporté environ 710.
- Le bois sert aussi aux planches : il faut maintenant choisir.
- Limite : peu de joueurs actifs, donc des chiffres indicatifs.

**Régler** : panel → Mon village → Niveaux & forge → « 🔥 Four à charbon » (bois, durée, taille de lot, ouverture).

## 4. Ce qui a changé

- **Four à part** : sa propre file, ni bâtiment ni terrain en plus, ni charbon, lingot ou pièce demandés. Il faut seulement la Scierie.
- **Sortie une par une**, récupération quand on veut, même après une longue absence. Le charbon prêt attend sans limite de temps.
- **Même charbon** que dans la mine : même stock, mêmes usages. L'inventaire le montre aussi dans « Fabrication ».
- **Pas un bloc miné** : ni profondeur, ni classement, ni collection, ni mission de minage.
- **Autel du bois** : peut raccourcir la cuisson. Son écran montre les deux fabrications.
- **Rappels** : pastille sur la carte, ligne « Au village » du Quotidien et notification téléphone (si activée) quand tout le lot est prêt.
- Fichiers : `server/charcoal.js`, `public/js/charcoal.js`, `public/js/village.js`, `server/altars.js`, `public/js/villageLife.js`, `public/admin/charcoal-admin.js`.

## 5. Équilibre vérifié

- **Achat et revente** : le bois ne s'achète pas et ne se vend pas en boutique, donc aucune boucle. Un charbon fabriqué se revend au prix habituel, dans le plafond de 50 000 pièces par jour.
- **Autel et compétition** : le charbon sert à la Forge, donc indirectement aux dégâts. L'autel ne crée pas de charbon : il fait gagner du temps, et c'est le bois qui limite. Je l'ai donc laissé ouvert, comme le ticket le permet. Une case du panel le ferme pour le charbon seul.
- **Quête hebdomadaire « fabrications »** : un lot entier compte pour une ; un lot accéléré en pièces ne compte pas.
- Aucun prix ni aucune recette existante n'a changé.

## 6. Vérifications

- **Tests locaux** : profil CRITIQUE, 410/410 fichiers, 3292/3292 verts, 23 min 11 s (arbre `196a590ee6fd`). Preuve réutilisée pour `develop` et la release, contenu identique.
- **GitHub Actions** : branche [success](https://github.com/ReC82/Dig/actions/runs/53284831753), `develop` [success](https://github.com/ReC82/Dig/actions/runs/53287263384), `main` [success](https://github.com/ReC82/Dig/actions/runs/53287679544).
- **Nouveaux tests** `test/charcoal-296.test.js` (10) : départ sans charbon, bois débité une fois, refus 1 ms avant l'heure, retour hors ligne, requête rejouée, deux appareils, fonte et construction payées avec ce charbon, planches et carriole en parallèle, autel, aucune table de minage touchée, réglages, arrêt.
- **Navigateur** (serveur de test, attentes avancées) : `test/e2e/charcoal-296.e2e.js`, 94 contrôles, 0 échec, en 320 FR, 320 NL, 390 ES, PC EN et au panel.
- **Non vérifié** : téléphone réel, et une vraie attente de 8 min en production.

## 7. Déploiement

- SHA déployé et servi : `a81e906` sur les deux domaines (200), script et image servis, journal sans erreur, `quick_check` ok.
- Copie de la base avant déploiement, deux démarrages : comptes, parties, classements, inventaires et fabrications identiques ; seuls des réglages, actualités et journaux s'ajoutent, plus deux tables.
- Sauvegarde vérifiée : `dig-20270102-115724-pre-deploy-a81e906.sqlite`. Même comparaison avec la production après mise en ligne : mêmes résultats.
- Page d'accueil chargée en 390 et 1280 px sans erreur de script (sans compte connecté). Version précédente : `f47f6e7`.

**Retour arrière** : d'abord le drapeau `charcoal` sur OFF dans le panel (un lot déjà payé se termine et se récupère), ensuite seulement le code `f47f6e7`. Jamais la base.

## 8. Recette UX

- Captures 320, 390 et PC relues : bouton Allumer et bouton Récupérer visibles sans défiler, cibles de 44 px au moins, aucun défilement horizontal (U2, U15, U16).
- Deux défauts trouvés sur les captures et corrigés : nom du charbon absent de la ligne de résultat, pages empilées en néerlandais.
- U13 : illustration originale, aucun placeholder. U14 : lueur du four, fumée sur la carte, rebond à la récupération ; arrêtés si l'appareil demande moins d'animations.

## 9. API IA

1 image (`charcoal-kiln`, `gpt-image-2.5-sunburst`), gardée au premier essai, environ 0,08 USD estimé. Aucun texte généré par IA.

## 10. Annonces et drapeaux

- Changelog joueur : `2027-01-02-four-a-charbon` (nouveauté). Bientôt : aucune annonce, la fonction est livrée active.
- Drapeau : `charcoal` absent → ouvert à tous les inscrits. Point « nouveau » sur la page du four pour qui a une Scierie.
- Audit des drapeaux : 100 lignes, 1 restreinte (magie du mineur, exception documentée), 0 à examiner. `charcoal` : ouvert à tous.

## 11. Choix faits seul

- **20 par lot** : couvre une absence de 2 h 40 sans immobiliser trop de bois. Réglable jusqu'à 100.
- **Quantité proposée au départ : 5**, pas le maximum, pour ne pas vider le bois par mégarde.
- **Description de la Scierie** mise à jour pour citer le charbon.
- Pas d'essai rapide : 8 min suffisent pour voir le premier charbon.

## 12. Décisions demandées

Aucune décision utilisateur nécessaire.

## 13. Reste à réaliser

Rien dans ce ticket. Idée signalée, non faite : un raccourci « Fabriquer au four » à côté d'un coût en charbon manquant.

## 14. Nettoyage

**Nettoyage fin de ticket #296** : 4 élément(s) supprimé(s) (905.2 Mo) · libre 16.90 Go → 17.78 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-296-AzVGoz (28.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-296/server/data/test-trial-hub-269-1347073.sqlite (968 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-a81e906 (437.8 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-296 (437.8 Mo)
