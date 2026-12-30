# Ticket #272 — Véritable écran de chargement DIG!

https://github.com/ReC82/Dig/issues/272 — session du 30/12/2026

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`aa97acf`, 30/12/2026 11:10), en attente de recette**

Déjà livré : le logo B dans l'en-tête (#264), mais un démarrage sombre avec une pioche générique → Cette session : un écran de chargement avec le
Digling de feu, et la même image pour l'icône de l'application et le démarrage Android.

## 2. D'où venait la capture

De l'écran **natif** d'Android, pas d'une page du jeu. Android le compose avec l'icône et la couleur de fond déclarées par DIG!. L'ancienne icône
avait un fond en dégradé, un peu plus clair que l'écran : c'est le « carré sombre ». Une reconstitution redonne la même image
(`ticket-272/demarrage-android-reconstitution.webp`, avant à gauche, après à droite).

Ensuite, le jeu lui-même n'affichait rien tant que ses 25 feuilles de style n'étaient pas arrivées.

## 3. Ce qui change

**Démarrage natif (Android, icône)**
- Icône : tête du Digling de feu et mot DIG!, dans la zone jamais rognée par les masques ronds.
- Fond uni, exactement de la même couleur que l'écran : plus de carré. Android ne permet ni texte ni animation à cet endroit.
- Icône iPhone et onglet du navigateur : même dessin.

**Écran de chargement du jeu** (`ticket-272/ecran-chargement.webp`)
- Emblème centré, lueur ambrée, « Chargement » et trois points turquoise animés, puis une petite phrase parmi 28, en FR/EN/NL/ES.
- Jamais deux fois de suite la même phrase ; elle change toutes les 6 s si l'attente dure.
- Il disparaît dès que le bloc est jouable. Aucun délai ajouté, aucune fausse barre de progression.
- Après 10 s : « C'est plus long que d'habitude » et « Réessayer », le chargement continue.
- En cas d'échec : message clair, « Réessayer » et nom du fichier en cause. Avant, le jeu restait figé sans explication.
- Le choix de la langue à la première visite montre aussi l'emblème (c'était une pioche).

## 4. SHA et procédure de test

- `develop` et production : `aa97acf` ; branche `feature/272-ecran-chargement` (`beeb2c2`).

- Tests : `node --test test/splash-272.test.js` ; parcours navigateur : `test/e2e/splash-272.e2e.js` (mode d'emploi en tête du fichier).
- Fichiers : `public/js/splash.js` (nouveau), `public/index.html`, `public/js/main.js`, `public/css/style.css`, `public/manifest.webmanifest`,
  `public/sw.js`, `public/reinitialiser.html`, `tools/pwa/make-icons.js`, `tools/logo/logo-b.js`, images dans `public/assets/pwa` et `public/assets/logo`.

## 5. Vérifications

**Temps de démarrage** (Chromium, téléphone simulé, médiane de 3 passages)

| Situation | Premier affichage avant | après | Jeu jouable avant | après |
|---|---|---|---|---|
| 4G, première visite | 1,13 s | **0,26 s** | 5,72 s | 5,79 s |
| 4G, visite suivante | 0,32 s | 0,35 s | 0,48 s | 0,57 s |
| Rapide, première visite | 0,42 s | **0,24 s** | 1,97 s | 1,96 s |
| Rapide, visite suivante | 0,23 s | 0,24 s | 0,40 s | 0,44 s |

L'écran apparaît donc bien plus tôt à la première visite. Le jeu, lui, est prêt au même moment ou jusqu'à 0,09 s plus tard ; avec trois passages, un écart
aussi petit reste proche de la variation normale.

**Parcours navigateur** : 23 contrôles sur 23 (Chromium) — 320, 390, tablette, téléphone couché, PC ; quatre langues ; mouvements réduits ; chargement long ;
fichier manquant puis Réessayer ; hors ligne ; première visite ; session et bloc conservés pour un compte connecté.

**Mise à jour** : un profil ouvert avec la version précédente passe à la nouvelle sans perdre sa partie locale.

**Tests** : profil CRITIQUE (service worker modifié).
- Local : 368/368 fichiers, 2922/2922 verts en 19 min 46 s ; preuve de l'arbre `7742f6e932a5` réutilisée pour develop et la release.
- GitHub Actions : branche success (https://github.com/ReC82/Dig/actions/runs/52725268336), develop success (https://github.com/ReC82/Dig/actions/runs/52727746172),
  main encore en cours à la rédaction (même contenu déjà vert sur develop et la branche) (https://github.com/ReC82/Dig/actions/runs/52728095721).
- Version réellement servie : `1.0.0+aa97acf` sur les deux domaines.

**Non vérifié**
- Vrai téléphone Android (application déjà installée, puis installation neuve) : aucun appareil ici, le démarrage natif est une reconstitution.
- iPhone et Safari : le moteur Safari ne démarre pas sur cette machine (bibliothèque système absente).
- Inscription par le formulaire : non rejouée à l'écran, elle n'est pas touchée.

**Données des joueurs** : aucune table, sauvegarde ni session modifiée ; pas de migration.

### Icône d'une application déjà installée

Chrome vérifie en général une fois par jour, au lancement, puis met à jour l'application quand elle est fermée, branchée et en Wi-Fi. L'ancienne pioche peut
donc rester quelques jours au démarrage natif. L'écran de chargement du jeu, lui, change tout de suite. Sur iPhone, l'icône est en général copiée à
l'installation : la retirer et la remettre peut être nécessaire. Se reconnecter ensuite suffit, la partie du compte est sur le serveur ; un
invité doit d'abord créer un compte. Source : https://web.dev/articles/manifest-updates

## 6. Déploiement

- SHA déployé : `aa97acf` ; avant : `9eb147c`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261230-111041-pre-deploy-aa97acf.sqlite`.
- Copie de la base de production : démarrage sain, empreintes identiques avant et après. Après déploiement : données identiques à la sauvegarde, intégrité `ok`,
  aucune erreur au journal. Essai réel sur dig.lodygames.com (390 et PC) : écran affiché, premier affichage à 0,25 et 0,32 s, aucune erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 9eb147c`, puis `sudo systemctl restart dig` (aucune donnée à restaurer).

**Test à faire (1 min)** : ouvrir DIG! depuis l'écran d'accueil du téléphone → le Digling de feu, « Chargement… » et une phrase, puis le jeu. Fermer et rouvrir :
la phrase change. Si la pioche apparaît encore juste avant, c'est l'ancienne icône installée, voir ci-dessus.

Classement : **Bloquant MVP public** (première impression).

## 7. Choix faits seul

- **Emblème carré plutôt que logo large** : le Digling y est plus grand sur un téléphone, et c'est la même image que l'icône, donc pas de changement de logo
  entre l'écran d'Android et celui du jeu. Pour le logo large : changer l'image dans `index.html`.
- **Fond brun très sombre** (`#1d120b`) : ambiance de mine chaleureuse, contour du logo préservé.
- **Ne pas attendre le réseau** : l'écran part dès que le bloc répond, comme avant ; la partie du compte se synchronise ensuite.
- **Nouveaux noms de fichiers pour les icônes** : les anciens sont gardés un an en mémoire par les navigateurs.
- **Pas d'image de démarrage iPhone** : elles n'existaient pas, le ticket ne les demande que dans ce cas, et rien ne permet de les vérifier ici. Un iPhone peut
  donc montrer un bref écran uni avant celui du jeu.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste à faire

Rien dans le ticket, hors retour après essai.

## Annexes

- **Recette UX** : U1/U2 (essentiel visible, pas de pavé), U13 (illustration IA de #264, aucun emoji), U14 (animation courte, mouvements réduits respectés),
  U15/U16 (aucun débordement ni défilement horizontal) tenus ; bouton de 48 px, statut annoncé aux lecteurs d'écran.
- **API IA** : aucun appel, sources de #264 réutilisées.
- **Changelog joueur** : `2026-12-30-ecran-de-chargement`. **Onglet Bientôt** : aucune annonce existante, livraison immédiate.
- **Nettoyage** : dossier de session, bases de test et worktrees de release et du ticket supprimés ; branche conservée.
