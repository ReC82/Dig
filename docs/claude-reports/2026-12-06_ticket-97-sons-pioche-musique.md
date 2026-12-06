# Ticket #97 — Sons de pioche selon matériau et musique d'ambiance facultative

- Ticket : [#97 — [P2][Audio] Sons de pioche selon matériau et musique d'ambiance facultative](https://github.com/ReC82/Dig/issues/97)
- Session DIGORCH du 06/12/2026 — branche `feature/97-audio-pioche-musique`
- Classement : **Après lancement** (P2, confort ; tout est éteint par défaut, aucun impact sur le MVP)

## 1. État réel

**Déployé en production (SHA `fea7931`) — en attente de recette** du propriétaire.

## 2. Résultat — ce que voit le joueur

- **Paramètres → 🔊 Sons et musique** (nouvelle rubrique, deux gestes depuis l'écran de minage :
  ⚙️ puis l'interrupteur) :
  - **🔊 Sons de pioche** On/Off + **curseur de volume** (affiché quand c'est activé) ;
  - **▶ Écouter les sons** : joue les 5 familles l'une après l'autre (terre, pierre, minerai, gemme,
    coffre — la dernière avec l'éboulement de casse), même si les sons sont éteints, sans changer le réglage ;
  - **🎵 Musique d'ambiance** On/Off + **curseur de volume**, indépendant des sons.
- **Les deux sont ÉTEINTS par défaut** (personne n'est surpris au travail). Réglages mémorisés sur
  l'appareil, comme la neige et les valeurs précises.
- Sons activés : **un petit son par coup validé**, différent selon le matériau du bloc ; le coup qui
  casse le bloc joue la même frappe suivie d'un court éboulement (un seul son par clic, pas deux
  effets). Pioche émoussée (#71) : frappe plus sourde et plus faible.
- Musique activée : nappe douce et lente (4 accords qui tournent toutes les 8 s, quelques « gouttes »
  cristallines au hasard), filtrée, au volume maximal volontairement bas. Elle ne démarre qu'après
  un toucher/clic, jamais au chargement.

### Familles de matériaux et sons (catégories réelles du catalogue #37)

| Famille (catégorie) | Blocs concernés (catalogue d'origine) | Son | Durée |
|---|---|---|---|
| `terre` | terre meuble, argile | « toc » sourd et grave (sinus 150→70 Hz + souffle grave) | 0,10 s |
| `pierre` | pierre, grès, granite, **blocs festifs** (#103, catégorie pierre), toute catégorie inconnue | claquement sec (bruit filtré ~1,7 kHz + corps 270→200 Hz) | 0,08 s |
| `minerai` | charbon, fer, or, gemme « sans gemme » | tintement métallique (partiels 1 180 / 3 257 Hz) | 0,22 s |
| `gemme` | rubis, émeraude, diamant | carillon cristallin doux (1 760 / 2 637 Hz) | 0,30 s |
| `coffre` | vieille caisse, coffres bois/fer | coup boisé (triangle 200→150 Hz + bruit ~900 Hz) | 0,09 s |
| casse (tout bloc) | coup qui détruit le bloc | + éboulement (bruit 1 800→280 Hz) dans le même son | +0,18 s |

Variations à chaque coup : hauteur ±4 %, volume 85–100 % (pas de répétition mécanique, matériau reconnaissable).

## 3. Changements réalisés (fichiers)

- `public/js/audio.js` (nouveau) — module `DigAudio` : préférences, synthèse Web Audio, limiteur de
  voix, musique générative, gestion arrière-plan/verrouillage, section Paramètres.
- `public/js/main.js` — un appel `DigAudio.hit(...)` dans `onBlockHit` **après** la vérification
  anti-bot et la limite de cadence (#74), juste après l'animation de frappe et avant les récompenses ;
  aucun son pour l'Auto-Dig ; section + liaison dans `renderSettings`.
- `public/index.html` — chargement de `js/audio.js` (versionné comme les autres scripts, mis en cache par la PWA).
- `public/css/style.css` — curseurs de volume et bouton d'essai (cibles tactiles ≥ 40 px).
- `public/js/i18n.js` (FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (IT, 1334/1334 ; « Volume sonoro » pour ne pas recopier le français, garde-fou du pilote italien).
- `server/content/changelog/2026-12-06-sons-et-musique.json` — entrée « Quoi de neuf ? » (feature, minor, lien Paramètres).
- `test/audio-97.test.js` (nouveau, 15 tests).

## 4. SHA, branche et procédure de test

- Branche : `feature/97-audio-pioche-musique` — commit `0668162`
- **SHA sur `develop` : `fea7931`** (merge `fea793103563a810e38a20cc0e2a54ed0dd076ef`) — déployé tel quel.

Procédure locale (sans toucher la production) :
```
cd <worktree> && npm ci && node --test test/audio-97.test.js && npm test
DB_FILE=test-97.sqlite PORT=3197 node server/index.js   # puis http://127.0.0.1:3197 → ⚙️ → Sons et musique
```

Tests automatisés : `node --test test/audio-97.test.js` (15/15) et `npm test` complet.
Contrôles couverts : défauts éteints ; aucun AudioContext tant que tout est éteint (même en cliquant) ;
réglages indépendants et volumes bornés ; familles = `CATEGORIES` de `server/blockCatalog.js` ;
variations bornées ; limiteur (≤ 4 voix, 8 coups/s tous joués) ; onglet caché → suspendu et muet ;
tout éteindre → contexte fermé ; contexte en attente d'un geste → son omis (jamais joué en retard) ;
musique jamais au chargement, seulement après un geste et si activée ; exemples à écouter sans
modifier le réglage ; navigateur sans Web Audio ; branchement (un appel, après la limite de cadence,
pas dans l'Auto-Dig ni à la destruction) ; aucun fichier son / appel réseau ; textes 5 langues.

## 5. Vérifications, limites, impact données

- `npm test` : **1297/1297** sur la branche (après correction de l'italien), sur `develop` fusionné et sur la release `fea7931`.
- `node scripts/check-player-changelog.js` : 22 entrées valides ; italien 1334/1334, `tools/i18n` sans erreur.
- **Chromium headless réel** (serveur de test, base de test), ordinateur 1280×900 et smartphone 390×844
  (tactile) : 10 coups réglages éteints → **0 AudioContext, 0 source** ; rubrique affichée, cases décochées ;
  case cochée → curseur de volume visible ; puis 30 clics → **22 coups validés = 22 sons joués**
  (les 8 autres clics tombaient pendant l'animation de casse, donc sans coup ni son) ; contexte
  « running », musique non lancée ; F5 → 0 contexte avant un geste, réglages conservés ; aucune erreur console.
- Non vérifié : écoute humaine réelle (pas de haut-parleur), iPhone/Android physiques, Firefox, Safari.

- **Impact données joueurs : aucun.** Aucune table, aucune sauvegarde, aucune route serveur
  modifiée ; les réglages audio sont en `localStorage` (`dig.audio.*`).
- **Coût / performance** : 0 octet téléchargé (aucun fichier son), aucun appel API/IA. Éteint :
  aucun contexte audio, coût nul. Activé : 4 à 6 nœuds audio éphémères par coup, un buffer de bruit
  de 0,5 s calculé une fois ; musique : ~5 oscillateurs toutes les 8 s et un minuteur par seconde.
- **Limites** : non testé sur un vrai iPhone/Android (pas d'appareil) ni Firefox/Safari ; le
  comportement iOS (mode silencieux respecté via la session audio « ambient », relance au premier
  toucher après verrouillage/appel) repose sur les API standard et doit être confirmé en recette.
  Sur mobile, le tout premier coup après un rechargement peut être muet (le navigateur n'autorise le
  son qu'à la fin du premier toucher) — choix volontaire plutôt qu'un son joué en retard.

## 6. Déploiement et test fonctionnel

**Déployé : `fea7931`** le 06/12/2026 à 07:34 (Bruxelles), précédent `a39450f`.
- Copie de la base de production démarrée avec la release (port 3122, `NODE_ENV=production`) : santé +
  `/api/version` OK, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** avant/après ; copie supprimée.
- `main` avancé en avance rapide `a39450f → fea7931`, `scripts/deploy.sh` de la release :
  sauvegarde vérifiée `~/backups/dig/dig-20261206-073439-pre-deploy-fea7931.sqlite`, santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+fea7931`,
  `/js/audio.js` 200 ; `journalctl -u dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs
  identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep a39450f` + `sudo systemctl restart dig`
  (aucun `npm ci` nécessaire, aucune donnée à restaurer). Plus simple encore : le son étant éteint par
  défaut, aucun joueur n'est affecté tant qu'il ne l'active pas.
- Classement : **Après lancement**.

### Test fonctionnel à faire par le propriétaire (≈ 3 min, téléphone puis PC)

1. Ouvrir le jeu : **aucun son**. Miner quelques blocs : toujours silencieux.
2. ⚙️ Paramètres → **🔊 Sons et musique** : les deux interrupteurs sont décochés.
3. Appuyer **▶ Écouter les sons** : 5 petits sons (terre, pierre, minerai, gemme, coffre + casse).
   L'interrupteur reste décoché.
4. Cocher **🔊 Sons de pioche** : un petit « toc » confirme, le curseur Volume apparaît. Revenir miner
   à 5–8 coups/s : un son par coup, timbre différent selon le bloc, jamais de cacophonie ni de retard
   de frappe. Pioche vide (émoussée) : son plus sourd.
5. Cocher **🎵 Musique d'ambiance** : nappe très douce. Régler les deux volumes indépendamment.
6. Changer d'onglet / verrouiller le téléphone : **silence**. Revenir et toucher l'écran : ça reprend.
7. F5 : rien ne joue avant le premier toucher ; réglages conservés. Décocher les deux : silence total.
8. Avec le téléphone en mode silencieux (iPhone) : aucun son attendu.

Résultat attendu : rien d'imposé, deux réglages indépendants, son discret et cohérent avec le matériau.

## 7. Choix techniques faits seul

1. **Sons synthétisés (Web Audio)** plutôt que des fichiers : aucune licence tierce à tracer (créations
   originales du projet), aucun téléchargement ni cache à gérer, latence minimale, variation naturelle
   gratuite, zéro dépense IA audio. Licence : code et sons = propriété du projet DIG!.
2. **Préférences par appareil** (`localStorage`), comme la neige et les valeurs précises : le son est
   un choix de contexte (téléphone dans le métro ≠ PC au bureau) ; pas de migration ni de champ de
   sauvegarde.
3. **Éteint par défaut pour les deux** (proposition du ticket) ; l'essai « ▶ Écouter » sert d'« essai
   d'activation simple ».
4. **Limiteur** : 4 voix max, 40 ms min entre deux sons ; au-delà le son est omis (le coup compte).
5. **Un son par coup validé** : rien pour les coups refusés (anti-bot, cadence, extension), rien pour
   l'Auto-Dig ; la casse est fusionnée dans le son du coup (pas d'effet séparé). Pas de son de
   découverte (facultatif, non nécessaire au MVP selon le ticket).
6. **Volumes** : courbe quadratique ; effets ≤ 0,55 et musique ≤ 0,22 de gain + compresseur sur les
   effets ; défauts 50 % / 30 %.
7. **Arrière-plan** : contexte suspendu sur `visibilitychange`/`pagehide`, fermé quand tout est éteint ;
   session audio « ambient » sur Safari/iOS (respect du mode silencieux, ne coupe pas la musique d'une
   autre app). Le réglage du système n'est jamais modifié.

## 8. Décisions demandées au propriétaire

Aucune décision bloquante. Après écoute :
1. L'ambiance des sons et de la musique te convient-elle ? (sinon : décrire « plus grave / plus doux /
   plus court » par famille — les recettes sont des chiffres faciles à ajuster.) Recommandation : garder
   et ajuster seulement si gênant.
2. Garder **les sons de pioche éteints par défaut** pour les nouveaux joueurs (recommandé tant que
   les retours ne sont pas collectés) ou les activer par défaut plus tard ?

## 9. Restant à réaliser (Après lancement)

- Recette réelle iPhone (Safari + PWA) et Android ; Firefox.
- Option : petit son de découverte d'objet / coffre ouvert (non fait volontairement, sur demande).
- Option : synchroniser les réglages audio entre appareils via le compte (si souhaité).
