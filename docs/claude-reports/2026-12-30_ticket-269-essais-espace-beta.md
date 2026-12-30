# Ticket #269 — Essais rapides hors du jeu normal, regroupés dans Paramètres → Bêta

https://github.com/ReC82/Dig/issues/269 — session du 30/12/2026

## 1. État réel

**@@ETAT@@**

Déjà livré : les essais rapides existaient (#219), mais leurs boutons étaient mélangés au village, à la Forge, à la Collection et aux Épreuves → Cette
session : ils ont tous quitté le jeu normal et se trouvent dans une seule liste, **Paramètres → Bêta → « Essais rapides »**.

## 2. Ce qui change pour le joueur

- **« Ton futur terrain »** ne propose plus aucun essai. L'écran montre l'explication, les stocks réels, la progression, où trouver les matériaux, la raison
  pour laquelle l'achat est impossible, puis le bouton d'achat éteint. Prix, prérequis et achat inchangés.
- **« Rupture »** n'est plus un bouton : c'est une simple information, partout où le raccourci de la boutique apparaît (village, monuments).
- **Petit téléphone** : les noms des matériaux ne sont plus coupés (« Pi… » avant) et le bouton d'achat est visible sans défiler, au-dessus des bulles.
- **Village, catalogue, Forge, Fonte, Maroquinerie, Camp, Puits, Cultures, Incubateur, Alchimie, Aventures, fiche de Niviko, œufs de progression, œufs cachés,
  Sceaux, Survie, Tour des mineurs, Digling animé** : plus aucun bouton d'essai.
- **Paramètres → Bêta** : un bouton « Essais rapides » remplace les onze boutons empilés. Il ouvre 28 essais groupés par thème, avec nom et durée. Accès pour tout
  inscrit, même sans village ; un invité lit « Crée un compte pour ouvrir les essais rapides ». Le même bouton est dans l'explication ouverte par le bandeau de bêta.
- Chaque essai dit une fois, à l'entrée, qu'il est gratuit et isolé. ✕, Échap ou Retour ramènent à la liste.

Inchangés : durées, règles, gains, isolation, droits, état des essais en cours, parties gratuites quotidiennes des Épreuves (de vraies parties).

## 3. Fichiers

- Nouveaux : `server/trialHub.js` (`GET /api/quick-trials`, lecture seule, liste tirée des drapeaux), `public/js/trialHub.js`, `public/css/trial-hub.css`,
  `test/trial-hub-269.test.js`, `test/e2e/trial-hub-269.e2e.js`, `test/e2e/_trial-hub.js`.
- Boutons, textes et champs d'API devenus inutiles supprimés (`village.js`, `creatures.js`, `adventures.js`, `seals.js`, `survival.js`, `tower.js`…).
- Règle mise à jour : `CLAUDE.md` (#219), `docs/OPERATIONS.md` (tableau : nom exact de chaque essai), `docs/UX-MOBILE.md` (U17).

## 4. SHA et procédure de test

Branche `fix/269-essais-espace-beta` · `develop` : @@DEV@@

`node --test test/trial-hub-269.test.js` échoue si un écran de jeu ouvre un essai ou si un essai du serveur manque à la liste.
Parcours réel : mode d'emploi en tête de `test/e2e/trial-hub-269.e2e.js`.

## 5. Vérifications

@@VERIF@@

**Données des joueurs** : aucune migration, aucun drapeau changé, aucune écriture.

### Recette UX

U1–U17 tenus sur les écrans modifiés (320, 390, tablette 820, PC ; français, anglais, néerlandais, espagnol, italien). U2 : une phrase, aucun jargon. U13 : la liste
utilise des pictogrammes, comme les boutons qu'elle remplace ; aucun nouvel objet de jeu. U14 : aucune animation nécessaire. U17 : essais tous conservés.
Captures avant / après relues : terrain (320, 390, tablette, PC), liste, Paramètres, Forge → Pierre, Collection → Diglings.

### API IA

Aucun appel IA.

### Changelog et Bientôt

Entrée `2026-12-30-essais-rapides-regroupes` (correction, mineure, inscrits). Pas d'annonce Bientôt : c'est une correction. Pas de point « nouveau » : la liste
n'est pas une zone du jeu et ne doit pas attirer un débutant.

## 6. Déploiement

@@DEPLOY@@

**Test à faire en jeu** (2 min) :

1. Avec le compte neuf, ouvrir Village : « Ton futur terrain » ne montre que l'achat du terrain, sans aucun essai.
2. Profil → Paramètres → Bêta → **Essais rapides** → choisir « Sacoche », lire la phrase « Essai gratuit », fermer avec ✕ : retour à la liste.
3. Avec le compte habituel, ouvrir Forge → Pierre : aucun bouton d'essai.

Classement : **Bloquant MVP public** (première impression d'un nouveau joueur) — levé par cette livraison après recette.

## 7. Choix faits seul

- **Pas d'option « Afficher les raccourcis d'essai »** : le ticket la prévoyait « si nécessaire ». La liste est à deux touches de Paramètres ; une option ajouterait un
  réglage et un second chemin à tester.
- **Suppression réelle des boutons**, et non masquage : rien ne peut réapparaître par erreur, et un test le garantit.
- **« Jouer pour de vrai »** reste à l'intérieur des essais de la Tour, de la Survie et des Galeries : il ferme la liste et ouvre le vrai mode.
- **Bandeau de bêta coupé dans le panel** : la rubrique Bêta garde le bouton « Essais rapides », sinon les essais deviendraient introuvables.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Restes

- Rien pour ce ticket. #257 n'est pas concerné et n'a pas été touché.
- Le premier terrain moins cher est le ticket #271 ; aucun coût n'a été modifié ici.
