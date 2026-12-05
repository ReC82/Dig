# Ticket #99 — Parrainage bêta : lien personnel partageable et inscriptions rattachées au parrain

Lien : https://github.com/ReC82/Dig/issues/99
Session du 05/12/2026 (soir). Ce rapport prend en compte la décision du propriétaire du 05/12 à 19:13 (Bruxelles) : **+1 fragment par nouveau filleul**. Cette décision remplace « aucune récompense ».

## 1. État réel

**Déployé en production (SHA `677e0f8`), en attente de recette.**
Version servie : `1.0.0+677e0f8` sur https://dig.lodygames.com et https://dig.lodylands.com.

Classement MVP : **Bloquant MVP public**. C'est une demande P0 du propriétaire pour la bêta en cours.

## 2. Résultat visible

### Pour le joueur

- **Profil → carte « 🤝 Inviter des amis »** (comptes inscrits seulement). Elle contient :
  - le lien personnel `https://dig.lodygames.com/?ref=<code>`. Le code compte 10 caractères aléatoires. Il ne contient ni l'ID, ni le pseudo, ni l'e-mail, ni la session. Il reste stable d'une visite à l'autre ;
  - le bouton **📋 Copier le lien**, avec le message « Lien copié ✔ » ou une solution de repli ;
  - le bouton **📤 Partager** (partage natif du téléphone), affiché seulement quand l'appareil le permet (Android, iPhone, PWA) ;
  - la règle « +1 fragment par ami qui s'inscrit et commence à jouer (10 blocs minés à la main, vérifiés par le serveur) » et le plafond de l'essai bêta ;
  - les compteurs : « Amis inscrits grâce à toi », « Fragments reçus », « Inscrits qui n'ont pas encore commencé » et « Comptés sans fragment (plafond de 7 jours) » ;
  - la phrase « Bêta : les règles du parrainage peuvent évoluer, sans promesse de gain futur. Ton e-mail et tes données ne sont jamais partagés. »
- **Arrivée par un lien d'ami :**
  - le code est retiré de l'adresse et gardé sur l'appareil pendant 30 jours. Il survit à F5, à la navigation, à la partie invitée (#95) et au rappel d'inscription ;
  - le message « Un ami t'a invité à découvrir DIG! Essaie la mine, puis crée ton compte… » s'affiche ;
  - le formulaire d'inscription porte la mention « 🤝 Invitation d'un ami : ton inscription lui sera rattachée. » ;
  - après la création du compte : « Ton compte est rattaché à l'ami qui t'a invité. Bienvenue ! ». Le nom du parrain n'est jamais affiché.
- **Crédit du parrain :**
  - quand le filleul a miné 10 blocs manuels validés par le serveur, 1 fragment est crédité ;
  - il est versé dans la sauvegarde du parrain à sa prochaine visite (connexion ou ouverture du Profil), avec le message « +1 fragment(s) de parrainage : un ami invité a commencé à jouer ! », qui reste aussi dans l'historique des notifications (#26).
- Textes disponibles en FR, EN, NL, ES et IT (pilote : mémoire de traduction complétée, aucun appel payant).

### Pour l'admin

Onglet Bêta → carte **« 🤝 Parrainage (#99) »** :
- état du programme et totaux : inscriptions parrainées (dont sur 7 jours), en attente, récompensées, au-delà du plafond, annulées, fragments crédités, fragments versés, fragments sur 30 jours ;
- **deux interrupteurs séparés, effet immédiat, journalisés** :
  - « Parrainage actif » : coupé, les liens sont refusés et plus aucun rattachement n'a lieu ;
  - « Récompenses de parrainage actives » : c'est l'arrêt d'urgence des fragments ;
- réglages : fragments par filleul (0–10), seuil de blocs (1–10 000), plafond sur 7 jours (0–100), quota du mode « sur invitation » (0–50) ;
- tableau par parrain (pseudo et compteurs agrégés, **aucun e-mail**) avec les boutons **⛔ Bloquer / ↩️ Débloquer** ;
- les 100 derniers parrainages, avec le bouton **🚫 Annuler** pour un abus ;
- le journal d'audit.

## 3. Changements (develop `677e0f8`, branche `feature/99-parrainage`, commit `fb2d262`)

| Fichier | Contenu |
|---|---|
| `server/referral.js` (nouveau) | Codes, rattachement, activation, plafond, versement, admin, journal. 5 tables **en ajout seul** : `referral_codes`, `referrals`, `referral_blocks`, `referral_settings`, `referral_audit`. |
| `server/index.js` | Rattachement dans la transaction de `POST /api/register`. Hook d'activation après chaque sauvegarde. Routes `GET /api/referral/:code` (public, limité), `GET /api/me/referral`, `POST /api/me/referral/collect` et routes admin `/api/admin/referral…`. |
| `server/beta.js` | `registerWithInvite(…, { referralPass, afterCreate })` : la création du compte et le rattachement se font dans la même transaction. Le quota optionnel du mode invitation y est appliqué. |
| `public/js/referral.js` (nouveau) | Capture de `?ref=`, conservation pendant 30 jours, dernier lien gagnant, vérification du lien, accueil. |
| `public/js/main.js` | Code envoyé seulement avec l'inscription, carte Profil, copie et partage, versement atomique, confirmations. |
| `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` | Textes FR/EN/NL/ES/IT. |
| `public/admin/*` | Carte Parrainage (DOM sans `innerHTML` dynamique, zone protégée contre la perte de saisie #61). |
| `test/referral-99.test.js` (nouveau) | 17 tests. |

## 4. Règles en vigueur (réglages initiaux, modifiables dans l'admin)

| Règle | Valeur | Remarque |
|---|---|---|
| Parrainage | ACTIF | Demande P0 du 05/12. |
| Récompenses | ACTIVES, **+1 fragment** | Décision du 05/12 19:13. |
| Activation du filleul | **10 blocs manuels validés** | Mesurés par `season_rankings.effective_manual_blocks`, c'est-à-dire après les contrôles anti-autoclic. Les blocs de la partie invitée transférée (#95) ne comptent pas, car ses compteurs classés sont remis à zéro. |
| Plafond | **5 filleuls récompensés / parrain / 7 jours glissants** | **Réglage prudent PROPOSÉ par l'agent**, pas une limite voulue par le propriétaire. Au-delà, le parrainage est compté mais marqué « sans fragment ». Aucun crédit différé n'est promis. |
| Mode d'inscription « sur invitation » | quota **0** | Le lien ne remplace jamais un code d'invitation. L'admin peut fixer un quota (inscriptions par lien / parrain / 7 jours). |
| Rétroactivité | aucune | Il n'existe aucun parrainage avant la mise en service (0 ligne en prod). |

Anti-abus en place :
- rattachement **uniquement à la création d'un nouveau compte** : jamais sur un clic, une visite, une connexion, un compte existant ou une inscription échouée ;
- `UNIQUE(referee_id)` : une seule attribution par compte, jamais réécrite ;
- `CHECK(referee_id <> referrer_id)` ;
- une session connectée au parrain ne peut pas créer un filleul avec le lien du parrain ;
- un filleul doit être plus récent que son parrain, donc aucun cycle n'est possible ;
- un crédit unique par filleul (transaction, statut relu) ;
- versement idempotent : deux versements simultanés ne donnent qu'un fragment ;
- aucune API client ne permet d'ajouter des fragments : `collect` ne verse que ce que le serveur a crédité ;
- blocage d'un parrain : son lien meurt immédiatement et ses filleuls en attente ne sont pas récompensés. Au déblocage, un nouveau lien est créé et l'ancien reste mort ;
- annulation d'un parrainage : il n'est plus compté ni versé. Un fragment **déjà versé n'est pas retiré**, car aucune sauvegarde n'est réécrite ;
- les limites d'inscription existantes (rate limiting, mode bêta) restent inchangées.

## 5. Vérifications effectuées

- `npm test` complet sur la branche et sur la release `677e0f8` : **1177/1177 réussis** (dont 17 nouveaux).
- Les tests #99 couvrent :
  - le lien stable et opaque ;
  - 0, 1 et 5 filleuls, avec le même lien utilisé plusieurs fois ;
  - aucune attribution sur une connexion, un compte existant, un e-mail déjà pris ou un mot de passe refusé (puis un nouvel essai réussi compté une fois), ni sur un code invalide ;
  - l'autoparrainage et les contraintes SQL ;
  - deux liens visités (le dernier gagne, sans réécriture) ;
  - 6 inscriptions simultanées ;
  - le seuil 9 puis 10 blocs ;
  - 1 seul fragment malgré des sauvegardes répétées ;
  - 2 versements simultanés donnant 1 fragment ;
  - un rejeu avec `fragments: 50` ignoré ;
  - le plafond (2 récompensés + 1 compté sans fragment) ;
  - l'arrêt des récompenses ;
  - le programme coupé puis réactivé ;
  - le blocage et le déblocage ;
  - l'annulation ;
  - les compteurs admin sans e-mail ;
  - les réglages bornés ;
  - le mode invitation (refus sans quota, quota 1 respecté, vrai code d'invitation, mode fermé jamais ouvert) ;
  - la partie invitée #95 (transfert sans perte, puis crédit seulement après de nouveaux blocs validés) ;
  - côté navigateur : la capture, F5, le dernier lien, l'expiration et une valeur forgée ignorée ;
  - les textes dans les 4 langues ;
  - les tests #57 (une seule voie de création de compte) et le pilote italien (100 %).
- Navigateur Chromium (serveur de test isolé, base jetable), sur PC 1280×900 et smartphone 390×844 : création du parrain, carte Profil, copie (presse-papiers vérifié), ouverture du lien par un autre navigateur, accueil, lien conservé après F5, mention dans le formulaire, inscription, lien oublié, notification « rattaché », compteur du parrain passé de 0 à 1.
- Copie de la base de production : empreintes (nombre de lignes et hachage des colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après démarrage. Seules les 5 tables de parrainage ont été ajoutées. La copie a été supprimée.
- **Non vérifié** : un vrai iPhone ou Android (partage natif), et la PWA installée. Sur iPhone, une PWA installée a son propre stockage : un lien ouvert dans Safari puis une inscription dans l'app installée ne garde pas le code. Le cas normal (lien ouvert puis inscription dans le même navigateur) fonctionne.

## 6. Déploiement

- SHA déployé : **`677e0f8`** (avance rapide de `main` depuis `f7090c6`).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261205-210859-pre-deploy-677e0f8.sqlite`.
- Après le déploiement :
  - les deux domaines répondent 200 avec la version `1.0.0+677e0f8` ;
  - `journalctl -u dig` ne montre aucune erreur ;
  - `pragma quick_check` = ok ;
  - les empreintes joueurs en production sont identiques à la sauvegarde pré-déploiement ;
  - les réglages par défaut sont en place ;
  - chargement en invité sur la prod (PC et mobile) : aucune erreur JavaScript, et un lien invalide est retiré de l'adresse puis oublié.
- Aucune génération IA n'était en cours au moment du déploiement (vérifié).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep f7090c6` puis `sudo systemctl restart dig`. Les tables ajoutées sont simplement ignorées par l'ancienne version. Aucune donnée joueur n'a été modifiée.

### Test fonctionnel à faire par le propriétaire (≈ 2 min)

1. Sur ton compte : jeu → **Profil** (icône personne) → carte « 🤝 Inviter des amis » → **Copier le lien**. Attendu : « Lien copié ✔ » et les compteurs à 0.
2. Ouvre ce lien dans une **fenêtre de navigation privée**, ou sur un autre téléphone. Attendu : le message « Un ami t'a invité… » et une adresse sans `?ref=`. Mine quelques blocs si tu veux, puis F5.
3. ⚙️ Paramètres → Compte → **Créer un compte** (compte de test). Attendu : la mention « 🤝 Invitation d'un ami… », puis « Ton compte est rattaché… » après la création.
4. Reviens sur ton compte → Profil (F5). Attendu : « Amis inscrits grâce à toi : **1** » et « Inscrits qui n'ont pas encore commencé : 1 ».
5. Avec le compte de test, **mine 10 blocs à la main**, puis attends la sauvegarde (≈ 30 s) ou recharge. Sur ton compte → Profil (F5). Attendu : le message « +1 fragment(s) de parrainage… », « Fragments reçus : 1 » et le compteur de fragments en haut augmenté de 1.
6. Admin (Ctrl+F5) → Bêta → « 🤝 Parrainage » : 1 inscription parrainée, 1 récompensée, 1 fragment versé, et ton pseudo dans le tableau.

Exemple d'URL (illustratif, pas un vrai code) : `https://dig.lodygames.com/?ref=abcd2efgh3`.

## 7. Choix techniques faits seul

- **Activation = 10 blocs manuels validés** plutôt qu'un fragment immédiat. C'est la solution sûre recommandée par le propriétaire contre les comptes jetables. Le seuil est modifiable.
- **Plafond 5 / 7 jours**, comme proposé dans le ticket. Au-delà, le parrainage est compté sans fragment, sans crédit différé : le jeu ne promet rien qui ne serait pas versé.
- **Versement par une route dédiée** (même schéma que l'ouverture d'un coffre : état local envoyé d'abord, puis crédit, révision et marquage dans une transaction), plutôt qu'une réécriture silencieuse de la sauvegarde du parrain. Ainsi, aucune progression en cours n'est écrasée sur un autre appareil.
- **Dernier lien ouvert = lien retenu** (recommandation du ticket), conservé 30 jours en `localStorage` pour survivre à F5, aux onglets et à la partie invitée.
- **Mode « sur invitation »** : jamais contourné. Le quota admin est à 0 par défaut. Le mode actif en production est aujourd'hui `open` (audité en base), donc le parrainage marche dès maintenant.
- **Aucune donnée privée** : le filleul ne voit pas qui l'a invité, le parrain ne voit que des compteurs, et l'admin voit des pseudos, jamais d'e-mail.
- Connexion Google : elle ne crée pas de compte (#57). Il n'y a donc pas de parrainage par cette voie.
- Italien : 22 textes traduits par l'agent dans la mémoire de traduction (`origin: ai`), sans appel API payant.

## 8. Décisions demandées au propriétaire

Aucune décision n'est bloquante. Recommandations :
1. **Plafond de 5 fragments / parrain / 7 jours** : le garder pour l'essai bêta (recommandé), ou le changer dans l'admin.
2. **Seuil de 10 blocs manuels validés** avant le crédit : le garder (recommandé), ou le changer dans l'admin.

## 9. Restes à faire

- *Après lancement* : la nouveauté joueur #102 (« récapitulatif au retour ») n'existe pas encore. Le message de crédit passe par la notification et l'historique #26. À brancher quand #102 sera livré.
- *Après lancement* : la liaison Discord + bonus unique fait l'objet d'un ticket distinct (#104). Coordination à prévoir : un même joueur ne doit pas cumuler les bonus pour fabriquer des filleuls.
- *Après lancement* : un éventuel crédit différé des parrainages au-delà du plafond (non promis aujourd'hui), et un rapport mensuel du taux de fragments par joueur. La carte admin donne déjà le total sur 30 jours.

Taux réel au déploiement : 0 parrainage, 0 fragment crédité (mise en service le 05/12 à 21:09).
