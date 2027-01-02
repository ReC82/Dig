# Ticket #272 — Véritable écran de chargement DIG!

https://github.com/ReC82/Dig/issues/272 — session du 30/12/2026

## Suite du 02/01/2027 — l'icône Android est toujours l'ancienne pioche

**EN LIGNE — BÊTA RÉELLE (tous)** — aucun nouveau déploiement ; version servie `1.0.0+c370f1b`.

Déjà livré : l'écran de chargement, accepté par le propriétaire → Cette session : nouveau contrôle de l'icône et de l'écran natif d'Android, toujours **non validés**.

**Conclusion : aucune cause n'est établie côté serveur, donc rien n'a été modifié. La réponse se trouve dans le téléphone ; un relevé de 2 minutes la donnera.**

### Ce que je corrige dans le diagnostic du 30/12

- **« Attendre une nuit en charge et en Wi-Fi » n'est plus un conseil valable.** Dans Chrome 159, cette attente a une limite : 23 h après la détection, la mise à
  jour part même sans charge ni Wi-Fi, dès que DIG! est fermé. Après trois jours, l'attente seule n'explique plus la pioche.
- **Une icône refusée l'est sans message.** J'avais écrit que Chrome pouvait demander l'accord du joueur. Cette demande est désactivée par défaut dans
  Chrome 159 : au-delà du seuil, l'ancienne icône reste, et le reste (couleur de fond) est mis à jour.
- **Le seuil n'est pas une garantie.** Notre écart est de 10,4 à 10,9 % selon la taille. Le code de Chrome accepte moins de 11 %, mais sa documentation dit
  « moins de 10 % ». Le service de Google qui fabrique l'application n'est pas observable. Si l'application avait été créée avec l'ancienne icône non
  masquable, l'écart serait de 11,8 à 12,3 % : refusée.
- **Le téléchargement de la nouvelle icône le 30/12 à 11:16** ne prouve pas que Chrome a programmé la mise à jour.

### Contrôles refaits le 02/01

| Contrôle | Résultat |
|---|---|
| Manifest et 3 icônes (2 normales, 1 masquable) | Identiques sur les deux domaines ; l'ancienne icône masquable n'existe plus (404) |
| Adresses | Nouveaux noms de fichiers ; adresse du manifest et identité de l'application inchangées, donc Chrome reconnaît la même application |
| Cache | Manifest revérifié à chaque fois ; aucune copie du manifest ou des icônes dans le cache du service worker |
| Installation neuve (Chromium 161, deux domaines) | Aucune erreur ; seules les nouvelles icônes sont proposées |

**Installation ancienne ou aussi les neuves ?** Tout indique que seule l'ancienne est touchée : rien de ce que DIG! sert ne contient encore la pioche. Ce n'est pas
vu sur un vrai écran d'accueil, faute de téléphone Android ici.

### Relevé à faire (2 min, sans rien désinstaller ni effacer)

1. Dans Chrome, ouvrir `chrome://webapks` et chercher **DIG!**. Absent : s'arrêter là et le dire.
2. Présent : faire une capture du bloc **DIG!** avant de toucher au bouton.
3. Toucher **Update DIG!**, ouvrir DIG! depuis l'écran d'accueil pendant 10 s, puis le fermer depuis les applications récentes.
4. Attendre 5 min, recharger la page, faire une seconde capture et regarder l'icône.

| Ce que montre la page | Ce que cela veut dire | Suite |
|---|---|---|
| DIG! absent | Simple raccourci (ou application créée par un autre navigateur) : un raccourci garde son icône pour toujours | Ajouter DIG! de nouveau depuis Chrome, puis retirer l'ancien ; aucune correction serveur possible |
| « Succeeded », nouvelle icône | Mise à jour faite | Volet natif validé |
| « Succeeded », pioche encore là, `Background color` = 29, 18, 11 | Mise à jour faite, icône refusée car trop différente | Correction de notre côté : même dessin, recadré pour passer nettement sous 10 % |
| `Background color` = 15, 15, 26 | L'ancienne version est toujours installée | Lire le statut ci-dessous |
| « Failed » | Google ou Android a refusé la mise à jour | Diagnostic à partir de la capture |
| « Scheduled » ou « Pending » | Pas encore faite | Fermer DIG!, attendre ; « Pending » : l'ouvrir une fois d'abord |

La page écrit la couleur ainsi : `rgba(29,18,11,1)` pour la nouvelle, `rgba(15,15,26,1)` pour l'ancienne.

**Pourquoi ne pas recadrer l'icône tout de suite ?** La cause n'est pas prouvée, le recadrage ne servirait à rien pour un raccourci, et il changerait un dessin validé.

**Tests** : rapport seul, aucun code changé. **Données des joueurs** : non touchées. **API IA** : aucun appel. **Recette UX** : aucun écran modifié.
**Changelog et Bientôt** : aucun ajout, rien de nouveau pour les joueurs. **Décision demandée** : aucune. **iPhone** : non vérifié.

Sources (Chrome 159.0.8154.112) :
[mise à jour](https://github.com/chromium/chromium/blob/159.0.8154.112/chrome/android/java/src/org/chromium/chrome/browser/webapps/WebApkUpdateManager.java) ·
[limite de 23 h](https://github.com/chromium/chromium/blob/159.0.8154.112/components/background_task_scheduler/android/java/src/org/chromium/components/background_task_scheduler/TaskInfo.java) ·
[page chrome://webapks](https://github.com/chromium/chromium/blob/159.0.8154.112/chrome/browser/resources/webapks/about_webapks.ts) ·
[seuil de 10 % documenté](https://developer.chrome.com/blog/improvements-to-web-app-updates)

## Suite du 30/12/2026 (11:34) — la pioche est encore sur le téléphone du propriétaire

> Conseil d'attente et seuil d'icône corrigés le 02/01/2027, voir la section précédente.

**EN LIGNE — BÊTA RÉELLE (tous)** — aucun nouveau déploiement ; version servie `1.0.0+6a7f7af`, qui contient l'écran de chargement (`aa97acf`).

Déjà livré : l'écran de chargement et la nouvelle icône → Cette session : contrôle de l'icône encore ancienne sur une application déjà installée.
L'écran du jeu est vu et correct sur un vrai Android (retour du propriétaire). Il reste seulement l'icône et l'écran natif.

**Conclusion : rien à corriger côté serveur, et la mise à jour normale devrait suffire.** Ce n'est pas encore constaté sur le téléphone.

| Contrôle | Résultat |
|---|---|
| Manifest et icônes sur les deux domaines | Identiques, nouvelle version, aucun ancien fichier cité |
| Cache | Manifest revérifié à chaque fois ; icônes sous de nouveaux noms ; le service worker ne garde ni l'un ni les autres |
| Installation neuve (Chromium, deux domaines) | Aucune erreur de manifest ni d'installation ; elle prendrait le Digling de feu |
| Journal du serveur, 11:16:07 | Une application Android installée (Chrome 159) a téléchargé le nouveau manifest **et** la nouvelle icône, à l'heure des captures |

**Ce que fait Chrome ensuite** (code source de la version 159.0.8154.112) :
- il installe la nouvelle icône plus tard, application fermée, téléphone **en charge** et en **Wi-Fi**, entre 1 h et 23 h après la détection ;
- si l'icône change trop (11 % ou plus), il peut garder l'ancienne ou demander l'accord du joueur. Son calcul, refait sur nos deux icônes, donne 10,8 % à toutes
  les tailles testées : elle doit donc passer seule. La marge est mince.

**Ne pas retoucher l'icône pour l'instant** : un autre dessin pourrait dépasser le seuil et bloquer les applications déjà installées. C'est aussi pourquoi rien
n'a été modifié dans cette session.

**Test à faire** : laisser le téléphone une nuit en charge et en Wi-Fi, DIG! fermé, puis regarder l'icône le lendemain.

**Si la pioche est toujours là après deux nuits**, sans rien désinstaller ni effacer :
1. dans Chrome, ouvrir `chrome://webapks`, trouver DIG! et toucher « Update DIG! » ;
2. ouvrir DIG!, attendre quelques secondes, le fermer complètement, patienter quelques minutes ;
3. recharger la page et noter la ligne « Update Status » (« Succeeded » ou « Failed ») : elle dira où reprendre.

**Non vérifié** : aucun téléphone Android ici. L'installation neuve est contrôlée jusqu'au manifest, pas sur un écran d'accueil. Le journal ne permet pas
d'identifier le téléphone ; l'heure et l'ouverture depuis l'icône concordent. Le service de Google qui fabrique l'application n'est pas observable.

**Tests** : rapport seul, aucun code changé. **Données des joueurs** : non touchées. **API IA** : aucun appel. **Recette UX** : aucun écran modifié.
**Changelog et Bientôt** : aucun ajout, rien de nouveau pour les joueurs. **Décision demandée** : aucune.

Sources : [code de Chrome 159](https://github.com/chromium/chromium/blob/159.0.8154.112/chrome/android/java/src/org/chromium/chrome/browser/webapps/WebApkUpdateManager.java) ·
[règles depuis Chrome 144](https://developer.chrome.com/blog/improvements-to-web-app-updates) · [mise à jour du manifest](https://web.dev/articles/manifest-updates)

## 1. État réel (première livraison)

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
  main success (https://github.com/ReC82/Dig/actions/runs/52728095721).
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
