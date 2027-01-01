# #293 — Réciter l'incantation à voix haute

Ticket : [#293 — [P2][Grimoire/UX] Réciter l'incantation à voix haute — prototype de reconnaissance vocale](https://github.com/ReC82/Dig/issues/293)

**EN LIGNE — BÊTA RÉELLE (tous)**, et dans l'essai rapide **EN LIGNE — TEST GRATUIT (tous)**. Version servie : `1.0.0+e5ca9fa`, 01/01/2027 à 13:42. En attente de ta recette.

Déjà livré : la page à reconstituer, l'incantation tracée et l'œuf Esprit (#292) → Cette session : la formule peut aussi être lue au micro, au choix.

![Accord au micro, accueil, écoute, réussite](ticket-293/incantation.jpg)

## 1. À essayer

**Dans le vrai jeu**, quand ta page sera complète. Tu as 1 morceau sur 5 et le jeu en donne 2 par jour au plus : pas avant le 2 janvier.

1. Collection → Grimoire → assemble la page → **🎙️ Réciter à voix haute**.
2. Sur ton téléphone Android, l'écran explique d'abord que c'est le service vocal de Google qui écoute. Accepte, puis autorise le micro.
3. Lis d'une traite : « Que le voile s'ouvre, que l'esprit s'éveille ». Les mots s'illuminent, puis l'œuf apparaît.

Aucun coût. 12 secondes d'écoute au plus. « ✍️ Tracer les signes » reste toujours à côté et donne le même œuf.

**Facultatif, dès maintenant (1 min)** : Paramètres → Bêta → Essais rapides → Grimoire. Même micro, même formule, rien de réel. C'est le moyen de savoir tout de suite si ton téléphone te comprend.

## 2. Est-ce faisable ? Oui, mais pas partout sur l'appareil

Le jeu utilise la reconnaissance vocale du navigateur : aucun prestataire ajouté, aucun coût.

| Appareil | Ce que le joueur obtient |
|---|---|
| Ordinateur, Chrome ou Edge 139+, Firefox 160+ | Écoute sur l'appareil si la langue est proposée. Le navigateur la télécharge une fois, après accord |
| Android, Chrome, y compris le jeu installé | Écoute par le service vocal de Google, après accord |
| iPhone et Mac, Safari 14.5+ | Écoute par le service vocal d'Apple, après accord. D'anciens signalements disent que cela échoue dans l'application installée : le message renvoie alors aux signes |
| Firefox Android et navigateurs sans reconnaissance | Signes seulement, et l'écran le dit |

Ce tableau vient des données de compatibilité de MDN lues le 01/01/2027 et de signalements publics, pas d'essais sur ces appareils. Je n'ai pas trouvé de liste officielle des langues disponibles sur l'appareil : le jeu pose la question au navigateur à chaque fois.

## 3. Ce qui change

- **Formule** en cinq langues, en mots courants, sous l'ancienne formule inventée.
- **Micro** : demandé seulement après le bouton. L'écoute s'arrête au succès, sur « Arrêter », en cas d'erreur, après 12 s, si l'onglet est caché ou si l'écran est quitté.
- **Tolérance** : accents, ponctuation, mots coupés ou voisins (« les prix s'éveillent ») passent. Une moitié de formule, l'ordre inversé ou une conversation ne passent pas. Environ une lettre fausse sur quatre est admise par moitié.
- **Échec** : un message court dit pourquoi (phrase incomplète, silence, micro refusé, pas de réseau…) et on réessaie sans rien perdre.
- **Passage au service distant** : jamais sans accord, même si l'écoute sur l'appareil échoue en cours de route.
- **Vie privée** : le son, le texte et le choix voix ou signes ne parviennent jamais à DIG!. Le serveur reçoit la même demande qu'avec les signes. Une ligne a été ajoutée à la page Confidentialité.
- **Inchangés** : morceaux, chances, 2 par jour, œuf unique, type Esprit. Aucune table ni donnée de joueur modifiée.

Fichiers principaux : `public/js/voiceRite.js` (nouveau), `public/js/grimoire.js`, `public/css/grimoire.css`, `public/js/audio.js` (musique en pause pendant l'écoute), `server/grimoire.js`, `server/previews.js`.

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 407 fichiers sur 407, 3267 tests sur 3267 verts en 23 min 19 s. La preuve (arbre `56f2bdc6c801`) a été réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/53136455415) success, [develop](https://github.com/ReC82/Dig/actions/runs/53139736354) success, [main](https://github.com/ReC82/Dig/actions/runs/53139998663) success.
- **6 tests dédiés** : comparaison en cinq langues, appareil compatible ou non, réussite, mauvaise phrase, silence, refus, panne de réseau, 12 s, annulation, onglet caché, écran quitté, aucun envoi ni stockage, serveur inchangé, drapeau et essai isolé.
- **Parcours navigateur** (Chromium, 320, 390 et PC, français, néerlandais, espagnol) : accord avant toute écoute, téléchargement de langue, chaque erreur, sortie de l'écran, œuf unique, demande au serveur identique à celle des signes, navigateur sans reconnaissance, essai rapide. Le parcours du #292 reste vert.
- **Plusieurs appareils à la fois** : couvert par le test serveur du #292, inchangé (quatre envois simultanés, un seul œuf).

**Non vérifié** : aucune vraie voix ni aucun vrai micro. Les parcours utilisent un moteur vocal simulé, car le navigateur de la machine n'a pas de service vocal. Restent donc inconnus la qualité de reconnaissance réelle, le téléphone Android, l'iPhone et le téléchargement réel d'une langue.

**Refaire le contrôle** : `node --test test/grimoire-voice-293.test.js` (avec `NODE_ENV=test`), puis `test/e2e/grimoire-voice-293.e2e.js` (mode d'emploi en tête de fichier).

## 5. Déploiement

- **SHA develop et déployé** : `e5ca9fa`, branche `feature/293-incantation-voix`. Version précédente : `24c6922`.
- **Sauvegarde vérifiée** : `dig-20270101-134208-pre-deploy-e5ca9fa.sqlite`.
- **Copie de la base** : démarrage sans erreur, 11 tables comparées identiques. Après mise en ligne : deux domaines en 200, base saine, mêmes tables identiques à la sauvegarde.
- **Audit des drapeaux** : 98 lignes, 0 à examiner.

- **Retour arrière** : panel → drapeau `grimoire_voice` sur OFF. Il reste les signes, rien n'est perdu. À faire aussi avant un retour au code `24c6922`.
- **Drapeaux** : `grimoire_voice`, absent avant, `public` après (décision `issue293-grimoire-voice-public-2027-01-01`, appliquée une seule fois ; un OFF du panel est respecté).

## 6. Recette UX

Captures relues en 320, 390 et PC : formule, explication et deux boutons visibles sans défiler, rien de recouvert (les premières captures montraient des boutons sur le texte, corrigé et désormais contrôlé). U2, U13, U14, U15 et U16 tenus : lueur douce pendant l'écoute, mots éclairés, mouvement réduit respecté, clavier et lecteur d'écran prévus. Aucun visuel manquant : l'image de la page est réutilisée, le micro est un pictogramme utilitaire.

## 7. Choix faits seul

- **Deux boutons de même taille** plutôt qu'un micro imposé : la voix reste un plaisir, pas un passage obligé.
- **Accord redemandé** à chaque ouverture de la page quand la voix quitte l'appareil. C'est un geste rare, et rien n'est à mémoriser.
- **Comparaison dans la page** et non sur le serveur, pour qu'aucune parole ne nous parvienne. Un tricheur peut sauter la voix, sans rien y gagner : les signes donnent déjà la même chose.
- **12 s et 25 %** : réglages du code, réversibles, à ajuster selon ton essai.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Suivi

- **API IA** : aucun appel.
- **Changelog joueur** : `2027-01-01-incantation-a-voix-haute` (nouveauté, mineure). **Bientôt** : aucune annonce, livré directement.
- **Classement** : après lancement.
- **Reste** : ajuster la tolérance si ton téléphone comprend mal la formule.

Sources : [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), [MDN available()](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static), [données de compatibilité MDN](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechRecognition.json), [WebKit 225298](https://bugs.webkit.org/show_bug.cgi?id=225298), [Safari iOS 14.5](https://firt.dev/ios-14.5/).

## 10. Nettoyage

**Nettoyage fin de ticket #293** : 3 élément(s) supprimé(s) (453.1 Mo) · libre 17.43 Go → 17.87 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-293-SB27kR (17.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-293/server/data/test-trial-hub-269-978815.sqlite (968 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-293 (434.8 Mo)

Le worktree de release et le serveur de test ont aussi été retirés.
