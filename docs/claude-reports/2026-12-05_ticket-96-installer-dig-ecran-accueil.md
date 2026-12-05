# Ticket #96 — [P0][UX mobile] Proposer l'installation de Dig sur l'écran d'accueil au bon moment

Lien : https://github.com/ReC82/Dig/issues/96 — rapport du 05/12/2026 (session digorch)

## 1. État réel

**Déployé en production (SHA `433b9ba`) — en attente de recette.**
Classement : **Bloquant MVP public** (découverte de l'installation sur téléphone, P0 bêta).

## 2. Résultat et changements

La PWA existante (#21) n'est pas modifiée (manifest, service worker, hors-ligne inchangés). Ajouts :

- **Invitation non bloquante** (`public/js/installPrompt.js`, module `DigInstall`) : petite carte en bas de
  l'écran de minage, au-dessus de la barre du bas, **smartphone seulement** (iPhone/iPad, Android).
  Le jeu reste jouable derrière (pas de voile, pas de modale).
  - Titre « ⛏ Installez Dig sur votre téléphone » + « Lancez le jeu directement depuis l'écran d'accueil,
    sans rechercher le site. »
  - Bouton **« Installer Dig »** UNIQUEMENT si le navigateur a fourni un vrai prompt natif
    (`beforeinstallprompt`, Chrome/Edge/Samsung Android) : `prompt()` au clic, `userChoice` respecté.
    L'application n'est considérée installée qu'à l'événement `appinstalled` (toast « Dig est installé… »).
  - Sans prompt natif (Safari iOS, Firefox…) : bouton **« Voir comment faire »** qui déplie des
    instructions courtes selon le navigateur : iPhone/iPad « Partager → Sur l'écran d'accueil → Ajouter » ;
    Android « Menu ⋮ → Installer l'application / Ajouter à l'écran d'accueil » ; Samsung Internet
    « Menu ≡ → Ajouter la page à → Écran d'accueil » ; navigateur intégré (Facebook, Instagram…)
    « ouvrir dans le navigateur ». Aucune API d'installation inventée sur iOS.
  - « Plus tard », ✕ ou Échap : reproposée au plus tôt après **7 jours** ; une carte ignorée ou un F5 compte
    comme « Plus tard » (jamais à chaque F5 ni à chaque bloc). « Ne plus me le proposer » : définitif sur
    l'appareil.
  - Jamais si Dig tourne déjà en application (`display-mode: standalone`, `navigator.standalone`), mémorisé
    pour le navigateur du même appareil ; jamais sur PC.
- **Moment** : après **30 blocs cassés** (total de la partie) et au moins 3 blocs dans la visite (jamais au
  chargement), sur l'écran de minage, sans tutoriel, sans aucune fenêtre ouverte (énigme anti-bot, coffre,
  découverte…), une seule fois par visite. Carte cachée si le joueur change d'onglet.
- **Coordination avec #95** : un **invité** voit d'abord « Sauvegardez votre progression » ; l'invitation à
  installer n'apparaît qu'à une **visite suivante**, et pas si le rappel d'inscription est de nouveau dû.
  Un joueur **connecté** (ou qui vient de créer son compte) la voit au seuil. Si le rappel #95 s'ouvre,
  la carte se ferme : jamais les deux ensemble.
- **Chemin permanent** : Aide (?) → « 📲 Installer Dig sur l'écran d'accueil » → mêmes instructions (ou le
  bouton natif s'il est disponible), même après « Ne plus me le proposer ». Masqué dans l'application installée,
  et sur PC sauf si le navigateur propose l'installation.
- **Réglages admin** (Config → « 📲 Installation sur l'écran d'accueil (smartphone) ») :
  `install_prompt_blocks` (défaut 30, 0 = jamais) et `install_prompt_snooze_days` (défaut 7, 1–365),
  appliqués sans redéploiement (`server/installPrompt.js`, transmis par `/api/seasons/current`).
- Textes FR/EN/NL/ES + italien (preview) à jour.
- Stockage local minimal : `dig_install_prompt_v1` (dates et choix), aucun identifiant, rien côté serveur.

Fichiers : `public/js/installPrompt.js` (nouveau), `server/installPrompt.js` (nouveau), `public/js/main.js`,
`public/js/guestProgress.js` (`DigGuest.settled`), `public/js/help.js`, `public/index.html`,
`public/css/style.css`, `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`, `server/db.js`
(2 réglages ajoutés, `ON CONFLICT DO NOTHING`), `server/index.js`, `server/seasons.js`,
`public/admin/admin.js`, tests.

## 3. SHA, branche, procédure de test

- Branche `feature/96-invitation-installation` (commit `4c3e748`), intégrée dans `develop` : **`433b9ba`**.
- Tests automatisés : `npm test` → **1157/1157** (worktree du ticket, `develop` et release `433b9ba`).
  Nouveau fichier `test/install-prompt-96.test.js` (11 tests : réglages serveur et bornes, plateformes,
  seuil/visite/délai/refus définitif, `appinstalled`, standalone, prompt natif et `userChoice`, entrée Aide,
  coordination #95, câblage, CSS, textes 5 langues).
- Essai navigateur réel `test/e2e/install-prompt-96.e2e.js` (Chromium headless, serveur de test, seuils
  abaissés) — **tout réussi, aucune erreur JavaScript** :
  - A. Android 390×844 invité : rappel #95 d'abord, aucune invitation dans la même visite ; visite suivante →
    carte compacte au-dessus de la barre, instructions Android dépliables, minage possible carte ouverte,
    cachée hors de l'onglet Dig ; F5 → pas répétée.
  - B. iPhone 320×568 connecté : invitation au seuil, le haut du bloc reste jouable, instructions Safari ;
    « Ne plus me le proposer » respecté ; Aide → instructions + « Fermer ».
  - C. Android 430×932 en anglais avec prompt natif simulé : « Install Dig », `prompt()` au clic, installé
    seulement après `appinstalled`.
  - D. Application installée (standalone) : ni invitation ni entrée Aide.
  - E. Ordinateur 1280×900 : aucune invitation, pas d'entrée sans prompt natif.

## 4. Vérifications et limites

- Non vérifié sur de vrais appareils : le prompt natif Chrome Android a été **simulé** (headless ne le
  déclenche pas) ; les libellés des menus des navigateurs peuvent varier selon la version.
- Un joueur qui désinstalle l'application depuis un appareil où elle a été lancée ne sera plus sollicité
  automatiquement (l'entrée de l'Aide reste disponible).
- Données des joueurs : aucune modification (aucune table touchée, 2 réglages ajoutés).

## 5. Déploiement

- Copie de la base de production démarrée avec la release (port 3122) : `/health` et `/api/version` OK,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  identiques ; seuls les 2 réglages `install_prompt_*` ajoutés.
- `main` avancé en avance rapide `c12e6a1 → 433b9ba`, `scripts/deploy.sh` de la release :
  sauvegarde vérifiée `~/backups/dig/dig-20261205-194712-pre-deploy-433b9ba.sqlite`, santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `1.0.0+433b9ba` ; journal sans erreur ;
  `quick_check` ok ; empreintes joueurs identiques à la sauvegarde ; page de production chargée en Android
  390×844 : entrée « Installer Dig » présente dans l'Aide, aucune erreur JavaScript.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep c12e6a1` + `sudo systemctl restart dig`
  (aucune migration à défaire).

### Test fonctionnel à faire par le propriétaire (uniquement le rappel, pas l'installation)

1. Sur un smartphone, dans le **navigateur** (pas l'application déjà installée), connecté : jouer jusqu'à
   dépasser 30 blocs cassés au total (un compte qui a déjà joué : 3 blocs suffisent après le chargement).
   → Une carte « ⛏ Installez Dig sur votre téléphone » apparaît en bas, le jeu reste jouable.
2. Android Chrome : bouton « Installer Dig » → fenêtre d'installation du téléphone. iPhone : « Voir comment
   faire » → 3 étapes Safari.
3. Toucher « Plus tard » puis recharger la page (F5) → plus d'invitation (prochaine dans 7 jours).
4. Aide (?) → « 📲 Installer Dig sur l'écran d'accueil » → les instructions s'affichent à tout moment.
5. Ouvrir Dig depuis l'icône de l'écran d'accueil → aucune invitation, aucune entrée d'installation dans l'Aide.
Astuce pour refaire le test : effacer les données du site (ou navigation privée).

## 6. Choix techniques faits seul

- Seuil en **blocs cassés** (30, réglable) plutôt qu'en minutes : mesure déjà fiable et sauvegardée,
  comme le rappel #95. 3 blocs minimum dans la visite pour ne jamais surgir au chargement.
- Proposition comptée **dès l'affichage** (ignorée = « Plus tard ») : garantit « jamais à chaque F5 ».
- Carte **repliée** par défaut sans prompt natif (« Voir comment faire ») : sur 320×568 la version dépliée
  couvrait le bloc ; sur écrans courts (≤ 700 px) la phrase descriptive est masquée tant que la carte est repliée.
- `beforeinstallprompt.preventDefault()` : la mini-barre automatique de Chrome est remplacée par l'invitation
  au bon moment.
- Invité : invitation seulement à une visite suivante au rappel #95 (« priorité à l'inscription »).
- Entrée permanente placée dans l'**Aide** (déjà présente sur tous les écrans) plutôt que dans Profil.

## 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Seuil 30 blocs et délai 7 jours modifiables dans Config.)

## 8. Restant à réaliser

- Recette sur vrai téléphone (Android Chrome avec prompt natif, iPhone Safari) — Après lancement si OK.
- Suggestion (non faite, hors périmètre) : mesurer anonymement le taux d'installation (`appinstalled`) si
  le propriétaire le souhaite.
