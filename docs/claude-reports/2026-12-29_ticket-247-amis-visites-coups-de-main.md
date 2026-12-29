# Ticket #247 : amis, visites de villages et coups de main

**EN LIGNE — BÊTA RÉELLE (tous)** pour les amis, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai. SHA servi : **`10e22ad`**

Déjà livré : le village et ses chantiers, sans lien entre joueurs → Cette session : amis, visite en lecture seule et coups de main gratuits.

## 1. Ticket

[#247, [P1][Social] Amis, visites de villages et coups de main aux constructions](https://github.com/ReC82/Dig/issues/247). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

Aucun lien entre joueurs hors Compagnies (duos). Les Compagnies ne changent pas.

## 3. Ce que le joueur peut faire

- **Ouvrir « Amis »** depuis une bulle du village (au-dessus de la pioche) ou depuis le Profil.
- **Inviter** par pseudo avec suggestions, accepter, refuser, annuler, retirer, bloquer, signaler. Deux invitations croisées créent l'amitié.
- **Visiter** le village d'un ami : terrain, bâtiments et chantiers, rien d'autre. Chacun peut fermer son village dans « Amis ».
- **Aider** un chantier : le gain est annoncé sur le bouton, puis le temps avant → après s'affiche. L'aidant ne gagne rien, sauf un merci.
- **Savoir qui a aidé** : avis dans la cloche, message à l'ouverture, journal, et « Coups de main reçus : −15 min » sur le chantier.

Fichiers principaux : `server/friendCore.js` (règles), `server/friends.js`, `server/friendsTrial.js`, `server/village.js` (`visitView`, `shorten`), `public/js/friends.js`, `public/admin/friends-admin.js`.

## 4. SHA et procédure de test

SHA intégré à `develop` : `10e22adb916c3f774ccd149032207589906c9cc5`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/friends-247.e2e.js`.

## 5. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, suite complète de 349 fichiers, 2752 tests sur 2752 verts en 17 min 29 s (arbre `7520dbb41e33`). Preuve réutilisée pour `develop` et la release, au contenu identique. Une première exécution, sans échec, a été arrêtée en route pour corriger la mise en page du panel.
- **GitHub Actions** : succès sur [la branche `63dc9f1`](https://github.com/ReC82/Dig/actions/runs/52586113448), [develop `10e22ad`](https://github.com/ReC82/Dig/actions/runs/52589316229) et [main `10e22ad`](https://github.com/ReC82/Dig/actions/runs/52589817063).
- **Version servie** : `1.0.0+10e22ad` sur les deux domaines (réponse 200), page chargée sans erreur dans un navigateur.
- **Tests ajoutés (19)** : invitations, refus, blocage, limites, minuit de Bruxelles, accès direct au village d'un inconnu, visite sans aucune écriture ni donnée privée, gain, quotas, double clic, deux appareils, fin de chantier pendant l'aide, amitié retirée entre-temps, comptes suspendus, OFF qui ne reprend rien, routes HTTP, notification de fin avancée.
- **Navigateur** (serveur de test, deux comptes) : invitation → acceptation → visite → aide → journal, à 320 (cinq langues), 390 et PC. Échéance avancée d'exactement 15 min.

### Recette accélérée (#219)

- **Chemin** : Profil → Paramètres → Bêta → « Essayer les coups de main ». Ouvert à tout inscrit, même sans village.
- **Durée** : environ 20 s de gestes ; un chantier d'essai de 6 h y dure 2 min. Jouée par la session.
- **Attendu** : aider Lumi (−15 min), lancer son propre chantier, puis recevoir trois aides : « 3 coups de main, 45 min gagnées ».
- **Isolé** : amis simulés, base entière comparée avant et après ; aucun vrai joueur, chantier ni quota touché.
- **Limite** : l'invitation d'un vrai joueur n'est pas simulée.

### À observer à l'usage, sans bloquer

Deux vrais comptes consentants, un vrai téléphone, et l'effet des aides sur le rythme des chantiers.

## 6. Déploiement et essai du propriétaire

- **Mise en ligne** : 29/12/2026 à 19:50 (Bruxelles), `a90ad8e` → `10e22ad`. Sauvegarde vérifiée : `~/backups/dig/dig-20261229-195005-pre-deploy-10e22ad.sqlite`. Après : `quick_check` = ok, aucune erreur au journal ; seule une sauvegarde normale d'un joueur actif diffère.
- **Base** : sept tables et une colonne ajoutées (`village_buildings.build_cut_ms`). Sur une copie de la production, douze tables de joueurs identiques avant et après démarrage.
- **Retour arrière** : couper le drapeau `friends` dans le panel suffit et ne reprend rien. Pour le code, revenir à `a90ad8e` ; un Camp d'entraînement encore en construction y reprendrait sa durée normale.
- **Essai réel avec deux comptes** :
  1. Compte A : Village → bulle « Amis » (deux casques) → pseudo de B → Inviter.
  2. Compte B : Profil → Amis → Accepter.
  3. Compte B (ou A) : « Visiter » l'ami dont un chantier est en cours → « Aider : −15 min ».
  4. L'autre compte : cloche ou « Amis » → « Merci à tes amis ! », et le temps du chantier a baissé.
- **Gain attendu** : 5 % de la durée de départ, 15 min au plus. Observé sur un chantier de 6 h : 15 min.
- **Classement** : Après lancement.

## 7. Choix techniques et barème

Tout se règle dans le panel → 🤝 Amis et coups de main.

| Réglage | Valeur | Origine |
|---|---|---|
| Amis au plus / demandes par jour | 50 / 10 | ticket |
| Gain | 5 % de la durée initiale, 15 min au plus | ticket |
| Aides par chantier / reçues / données par jour | 3 / 3 / 5 | ticket |
| Demandes en attente, envoyées / reçues | 10 / 30 | choix de la session, contre le spam |
| Nouvelle demande après un refus | 30 jours | choix de la session |
| Blocs cassés à la main avant d'aider | 50 | choix de la session, contre les comptes secondaires |

- **Une aide par jour et par paire**, dans un sens ou dans l'autre : deux comptes ne peuvent pas s'aider en boucle.
- **Refus neutre** : bloqué, refusé récemment ou boîte pleine donnent la même réponse, qui ne révèle rien.
- **Adresse IP** : simple signal dans le panel, aucun blocage automatique. Une famille ou une école partage la même.
- **Visites ouvertes par défaut** entre amis mutuels. À fermer d'une case.
- **Chantiers aidables** : construction du Camp d'entraînement, améliorations de bâtiments, extensions. Exclus : Forge (branches), incubation, cultures, artisanat, combats.
- **Pas de notification téléphone** pour les amis dans cette version : la cloche suffit.

## 8. Décisions demandées

Aucune.

## 9. Reste

- #248 (Confréries) pourra s'appuyer sur ces amitiés.
- #269 regroupera tous les essais dans Paramètres → Bêta ; celui-ci y est déjà.

## API IA

Un appel image `gpt-image-2.5-flare` : icône « Amis », deux casques et une lanterne. Coût estimé : 0,071 USD. Aucune autre image nécessaire.

## Recette UX

Tenus sur captures 320, 390 et PC : pas de défilement horizontal, aucun texte coupé, « Aider » visible sans défiler à 390, règles derrière ⓘ, boutons d'au moins 44 px, bouton Retour et Échap, clavier, mouvement réduit, aucun mot de bêta dans les écrans, icône propre (U13), animation courte sur l'aide (U14). Non testé sur un vrai téléphone.

## Drapeaux, changelog, Bientôt

- **Drapeaux** : `friends` absent → public ; `friends_trial` absent → test gratuit. Audit : 0 restreint, 0 à examiner.
- **Changelog joueur** : `2026-12-29-amis-visites` (nouveauté). **Point « nouveau »** : Village › Amis.
- **Bientôt** : aucune annonce n'existait pour cette fonction, rien à remplacer.

## Nettoyage

Serveurs de test arrêtés, copies de la base supprimées. Le worktree du ticket est retiré après l'intégration de ce rapport.

**Nettoyage fin de ticket #247** : 2 élément(s) supprimé(s) (355.9 Mo) · libre 19.63 Go → 19.97 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-247-IQxOFk (14.9 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-10e22ad (341.0 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-247 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
