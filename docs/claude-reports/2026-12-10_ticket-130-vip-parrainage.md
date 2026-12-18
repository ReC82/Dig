# Ticket #130 — Pass VIP facultatif et parrainage : architecture après rééquilibrage

- Ticket : [#130 — [P2] Pass VIP facultatif et parrainage — architecture après rééquilibrage](https://github.com/ReC82/Dig/issues/130)
- Cadrage : GO du propriétaire du 09/12 (« lancer l'idée et préparer le chantier ») + complément du 09/12 16:43 (VIP transversal, PvP 1 vs 3 combats, matrice gratuit/VIP).
- Session : 10/12/2026 (DIGORCH), branche `feature/130-vip-parrainage`.
- Classement : **Après lancement**. Rien ici ne bloque le MVP public ; le VIP dépend du rééquilibrage #129 (pas encore validé) et d'une audience suffisante (#123 : ≈ 150–200 joueurs actifs/mois).

## 1. État réel

**Déployé en production (SHA `c628712`), entièrement éteint — en attente de tes décisions (§ 11).** Architecture isolée + étude. Rien ne change pour les joueurs :

- aucun paiement, aucun tarif, aucun avantage de jeu branché, aucune attribution réelle, aucune attribution rétroactive, aucune annonce ;
- la nouvelle avant-première `vip_pass` est **OFF** ; la récompense VIP du parrainage est **OFF** ;
- les fragments du parrainage #99, les duels #126 et tous les quotas actifs sont **inchangés**.

Pas d'entrée de changelog joueur : rien n'est visible en jeu (`Changelog-joueur: aucun (architecture VIP éteinte, étude)`).

Le SHA sur `develop` et le SHA déployé sont donnés en section « Intégration et déploiement ».

## 2. Résumé pour décider (2 minutes)

1. **Un registre serveur des droits VIP existe maintenant**, éteint. Chaque attribution ajoute N jours. Les jours se cumulent et prolongent la période en cours. Il n'y a **jamais de renouvellement automatique**. Chaque ligne a une clé d'unicité (pas de double attribution) et peut être révoquée. Un plafond de jours restants cumulés existe (120 par défaut), et tout est journalisé dans un journal en ajout seul.
2. **Tu peux le tester seul, sans risque.** Mets l'avant-première `vip_pass` en **privé** sur ton compte, puis attribue-toi des jours dans 👑 Pass VIP. Ce sont des **droits de test**, effacés par la réinitialisation du bac à sable. Dans le jeu, le bouton 🧪 Aperçu affiche « VIP actif jusqu'au … (N j restants) » et précise qu'aucun avantage n'est appliqué.
3. **Parrainage → VIP, prêt mais éteint, avec tes chiffres** :
   - 7 jours au parrain par filleul validé, au plus 5 filleuls récompensés à vie (35 jours) ;
   - 7 jours au filleul (question 1 : est-ce bien ce que veut dire « 7 jours chacun » ?) ;
   - seuil : 100 blocs manuels validés par le serveur ;
   - une seule décision par parrainage, prise dans une transaction.

   Pour l'activer, il faut : `GO` + une note, **et** l'avant-première ouverte à tous. **Pas de rétroactivité** : seuls les parrainages créés après l'activation comptent. Un aperçu sans écriture chiffre la rétroactivité : aujourd'hui, **1 parrainage**, dont le filleul dépasse 100 blocs (soit 7 + 7 jours si tu l'accordes).
4. **PvP gratuit 1 combat / VIP 3 combats = pay-to-win permanent, à éviter.** Les fragments achètent des **reliques permanentes**, dont l'Œil du mineur : +2 à +10 dégâts par clic, alors que la pioche maximale fait 15. Simulation avec les tables de coffres **réellement publiées**, joueur régulier, acceptation médiane des défis :
   - hors PvP, il gagne ≈ 5,5 🔮 par semaine ;
   - gratuit 1 combat : +6,3 🔮/semaine, Œil au maximum en **10,2 semaines** ;
   - VIP 3 combats : +12,6 🔮/semaine, Œil au maximum en **7,0 semaines** ;
   - soit **+53 % de fragments** et un avantage de dégâts permanent qu'on ne peut pas rattraper.

   **Recommandation** : un **plafond de fragments PvP commun à tous**. Les combats VIP en plus seraient honorifiques (0 🔮, statistiques et historique seulement), ou se débloqueraient gratuitement par l'activité. #126 n'est pas modifié avant ton arbitrage.
5. **Matrice gratuit/VIP** (§ 5) :
   - tout ce qui compte reste **gratuit** : minage, inventaire, monuments, collections, missions, PvP, village futur ;
   - le VIP ajoute du **confort** (sans pub, bonus ×2 sans visionnage aux **mêmes limites**), de la **personnalisation** (badge, cadre, couleur, décorations) et du **suivi** (statistiques et historique étendus) ;
   - **exclus** : vitesse de recharge, ×3, gemmes, fragments, coffres, points de saison.
6. **Ce que j'ai vérifié sur l'existant** : la récompense actuelle du parrainage est **+1 fragment** par filleul actif (10 blocs, plafond 5 sur 7 jours). En production : 1 parrainage, crédité et versé. Je ne l'ai **pas modifiée**. Le VIP du parrainage s'ajoute à côté, sans la remplacer (question 2).

## 3. Données réelles (copie en lecture seule de la production du 09/12 ≈ 23:00 UTC, agrégats anonymes)

| Mesure | Valeur |
|---|---|
| Comptes | 8 |
| Parrainages (#99) | 1, statut `credited`, 1 🔮 versé ; réglages : programme ON, récompense 1 🔮, seuil 10 blocs, plafond 5 / 7 jours |
| Filleuls à ≥ 100 blocs manuels validés | 1 sur 1 |
| Duels PvP (#126) | drapeau `off` (aucune ligne `pvp_*`) |
| Avant-premières (#131) | aucune ouverte |
| Tables de coffres minés publiées (v2 du 10/11) | ≈ 0,01 / 0,03 / 0,14 🔮 par coffre commun / rare / épique, contre 0,2 / 0,5 / 1,1 pour les tables d'origine du code |
| Reliques (catalogue publié) | 6 reliques × 5 niveaux = **1 617 🔮** ; Œil du mineur 129 🔮 pour +10 dégâts/clic |
| Fragments du meilleur compte | ≈ 200 🔮 au total, depuis le début (dépensés + solde) |

Avec les tables publiées, les fragments sont **rares** : le trophée hebdomadaire (1 🔮), les événements et le parrainage pèsent plus que les coffres. Une source de **6 🔮 par jour** (PvP #126) multiplierait donc le revenu de fragments d'un joueur régulier par ≈ 3 (§ 6).

## 4. Architecture livrée (éteinte)

### 4.1 Serveur

- `server/vip.js` (nouveau) :
  - **Tables en ajout seul** (`CREATE TABLE IF NOT EXISTS`) : `vip_grants`, `vip_referral_rewards`, `vip_settings` et `vip_audit` (ajout seul, déclencheurs anti-modification). Aucune table existante n'est modifiée.
  - **Registre** : `vip_grants(user_id, source, source_ref, days, sandbox, granted_at, actor, note, revoked_at)`, avec `UNIQUE(source, source_ref, sandbox)`.
    - Sources : `admin`, `compensation`, `referral_referrer`, `referral_referee`.
    - La source `purchase` est **réservée et refusée** : aucun paiement n'est branché.
  - **Périodes** (fonction pure `timeline`) : une attribution commence à `max(sa date, fin de la précédente)`. C'est le cumul avec prolongation. Une révocation retire ses jours et recalcule les périodes suivantes.
  - **Visibilité** : avant-première `vip_pass` du cadre #131.
    - OFF : `GET /api/me/vip` répond 404 (même réponse qu'une route inconnue) et aucune attribution n'est possible.
    - Privé ou pilote : **droits de test** (`sandbox = 1`), effacés par « Réinitialiser » dans 🧪 Avant-premières.
    - Public : droits réels, attribution manuelle avec `GO`.
  - **`isActive(userId)`** existe, mais **aucun code de jeu ne l'appelle** : aucun avantage n'est branché.
  - **Catalogue d'étude `BENEFITS`** : déclaratif (`wired: false` partout), avec un statut `proposed`, `later` ou `excluded` et l'effet sur le classement. Il reprend la matrice du § 5.
  - **Parrainage → VIP** (`onSave`, appelé après la sauvegarde du filleul, juste après `referral.onSave` de #99). Il ne fait rien tant que :
    - la récompense est OFF (défaut) ;
    - ou l'avant-première n'est pas publique ;
    - ou le parrainage est antérieur à `referral_since` ou révoqué ;
    - ou le filleul n'a pas assez de blocs manuels **validés** (`season_rankings.effective_manual_blocks`, #73).

    La décision est **unique** : clé primaire = id du parrainage, transaction. Statuts : `granted`, `capped` (plus de 5 filleuls récompensés à vie), `blocked` (parrain bloqué dans #99) ou `banked_full` (plafond de jours cumulés).
  - **Rétroactivité** : `retroPreview()` chiffre sans rien écrire. À l'activation, `referral_since` est fixé à « maintenant » : rien d'antérieur n'est attribué.
  - **Confidentialité** : le joueur ne voit que son statut et des compteurs. L'identité d'un filleul ou d'un parrain n'apparaît jamais (vérifié par un test).
- `server/vipRoutes.js` (nouveau) :
  - joueur : `GET /api/me/vip` ;
  - admin : `GET /api/admin/vip`, `PUT /api/admin/vip/settings`, `POST /api/admin/vip/grants` (avec `requestId` pour l'idempotence) et `POST /api/admin/vip/grants/:id/revoke`.
- `server/previews.js` : déclaration de la fonctionnalité `vip_pass` (OFF). Une avant-première « sans stock » (`items: 'none'`) refuse l'injection d'articles de test.
- `server/index.js` : `vip.init()` au démarrage, enregistrement des routes et appel inerte `vip.onSave()` dans la sauvegarde.

### 4.2 Interfaces

- Panel, nouvelle rubrique **👑 Pass VIP** (`public/admin/vip-admin.js`, `index.html`, `admin.js`, `docs/admin-navigation.md`) :
  - état ;
  - attribution manuelle (compte, jours, source, note obligatoire, GO pour un droit réel) ;
  - révocation avec raison ;
  - réglages de la récompense parrainage, avec activation par GO + note ;
  - aperçu rétroactif ;
  - catalogue d'étude ;
  - journal.
- Jeu : dans la fiche 🧪 Aperçu (visible seulement par un compte listé), une section « 👑 Pass VIP (aperçu) » affiche le compteur de jours, « aucun renouvellement automatique, aucun paiement » et « aucun avantage n'est encore appliqué ». Textes en FR, EN, NL et ES.

### 4.3 Réglages par défaut (tous modifiables dans 👑 Pass VIP)

| Réglage | Défaut | Bornes |
|---|---|---|
| Récompense VIP du parrainage | **OFF** | GO + note + avant-première publique |
| Jours au parrain par filleul validé | 7 | 0–31 |
| Jours au filleul | 7 | 0–31 (0 = rien au filleul) |
| Filleuls récompensés à vie par parrain | 5 | 0–50 |
| Blocs manuels validés du filleul | 100 | 10–100 000 |
| Jours restants cumulés au plus | 120 | 7–730 |
| Jours au plus par attribution manuelle | 31 | 1–365 |

### 4.4 Ce que le futur branchement d'un avantage demandera (non fait)

Chaque avantage sera branché par un ticket séparé, **après** validation de #129, avec ses propres tests :
- sans pub : `ads.js` ;
- ×2 sans visionnage : `monetization.js`, même rechargement de 5 min ;
- capacité de pioche : `pickaxeCharges.observeSave`, recharge inchangée.

Un paiement demanderait en plus :
- un Merchant of Record (#123) ;
- des webhooks signés et idempotents, qui alimenteraient `vip_grants` avec `source = 'purchase'`, `source_ref = id de transaction` ;
- une résiliation aussi simple que la souscription ;
- une validation juridique.

## 5. Matrice gratuit / VIP (proposition, rien n'est appliqué)

Principe : **ne jamais dégrader le gratuit**. Tout contenu majeur reste gratuit. Le VIP vend du confort, de la personnalisation et du suivi, jamais de puissance permanente.

| Domaine | Gratuit (inchangé) | VIP proposé | Valeur perçue | Coût marginal | Impact classement |
|---|---|---|---|---|---|
| Minage, pioche 5 000 / 10 s | tout | réserve +25 % **plus tard** (après #129), recharge **jamais** plus rapide | moyenne | 0 | +0,5 à +1 % (+25 %), +4 à +5 % (×2) ; recharge 8 s : +9 à +12 % → **exclu** |
| Bonus « pub » ×2 pièces | ×2 2 min / 5 min en regardant | même ×2, mêmes limites, **sans visionnage** | forte | 0 (perte de revenu pub) | 0 à +2,6 % |
| Publicité | bannières si un jour activées (OFF aujourd'hui) | aucune | forte | perte de revenu pub | 0 |
| PvP (#126) | à arbitrer : 1 ou 3 combats | combats en plus **honorifiques** (0 🔮), ou déblocage gratuit par l'activité | moyenne | 0 | **0 si plafond de fragments commun**, sinon +53 % de fragments (§ 6) |
| Inventaire, monuments (#132), collections, missions, village futur | tout | décorations, skins, cadres de monument exclusifs | moyenne | images IA plafonnées | 0 |
| Profil, statistiques | l'existant | statistiques et historique étendus (séries, records, graphiques) | moyenne | stockage faible | 0 |
| Cosmétiques | badges, pionnier (#119) | badge « Soutien », cadre, couleur de pseudo distincte | forte | 0 | 0 |
| Avant-premières (#131) | — | accès anticipé non compétitif, sans gain transférable | moyenne | 0 | 0 |
| Crédits IA (village futur) | — | **plus tard**, plafonnés (#22/#110), aucune dépense sans plafond actif | moyenne | **réel** (coût de chaque image, plafond #22) | 0 |
| Gemmes, fragments, coffres, points de saison, ×3 | sources de jeu | **exclu** | — | — | pay-to-win ou loot box (BE) |

**Scénarios de conversion et de rentabilité** : je reprends #123 sans le refaire (VIP 4,99 €, net ≈ 3,44 € via un Merchant of Record, seuil ≈ 180–200 joueurs actifs par mois).

Avec cette matrice, aucun coût marginal significatif ne s'ajoute, sauf les crédits IA, qui restent **à exclure** tant que leur plafond par abonné n'est pas fixé (proposition : ≤ 0,50 € par mois et par VIP, soit ≈ 15 % du net).

Le parrainage VIP coûte **0 € de trésorerie**. Son coût est une **perte de revenu potentielle**, nulle aujourd'hui puisqu'aucun VIP n'est vendu. Au plus, il donne 35 jours par parrain, soit ≈ 1,2 mois de VIP (≈ 5,8 € de valeur faciale à 4,99 €/mois) pour 5 joueurs réellement actifs recrutés, ce qui est très favorable à l'audience.

## 6. PvP : 1 combat gratuit contre 3 VIP (simulation)

Outil : `node tools/balance/vip-pvp-130-sim.js --runs 40 --weeks 26` (≈ 5 s).

Il reprend le simulateur d'économie #49/#129 avec les **tables de coffres publiées** (v2), la boutique de fragments fermée et +1 🔮 de trophée hebdomadaire. Il y ajoute l'espérance PvP du barème #126 (60/120/180 s → 1/2/3 🔮).

Hypothèses : victoire 50 % ; taux d'acceptation des défis en population faible de 30 % (faible), 60 % (médian) ou 90 % (fort). Un défi sans adversaire ne rapporte rien.

**Fragments PvP espérés par jour actif**

| Scénario | Acceptation faible | Médiane | Forte |
|---|---|---|---|
| Gratuit 1 combat (palier au choix, 3 🔮 au plus) | 0,45 | 0,90 | 1,35 |
| Gratuit 1 combat limité à 1 min (1 🔮 au plus) | 0,15 | 0,30 | 0,45 |
| 3 combats (#126 actuel, ou VIP) — 6 🔮 au plus | 0,90 | 1,80 | 2,70 |
| VIP 3 combats, plafond commun 3 🔮/jour | 0,83 | 1,53 | 2,09 |

**Semaines pour l'Œil du mineur au maximum (129 🔮) · toutes les reliques (1 617 🔮)**, acceptation médiane

| Profil (🔮 hors PvP par semaine) | Sans PvP | Gratuit 1 combat | Gratuit 1 min | 3 combats / VIP | VIP, plafond commun 3 🔮 |
|---|---|---|---|---|---|
| Débutant 20 min/j, 4 j/7 (≈ 1) | 90,7 · jamais | 26,7 · 318 | 50,4 · jamais | 15,4 · 187 | 17,7 · 213 |
| Régulier 1 h/j (≈ 5,5) | 17,0 · 114 | **10,2 · 81** | 14,0 · 101 | **7,0 · 63** | 7,8 · 68 |
| Assidu 3 h/j (≈ 10) | 9,7 · 43 | 7,0 · 39 | 8,8 · 41 | 5,5 · 35 | 5,9 · 36 |

**Lecture**

- Avec les tables publiées, **le PvP devient la première source de fragments**. Pour un régulier, 3 combats par jour triplent son revenu de fragments (5,5 → 18 🔮/semaine).
- **Gratuit 1 combat contre VIP 3 combats** : le VIP obtient l'Œil du mineur au maximum **3 semaines plus tôt** et l'ensemble des reliques ≈ 18 semaines plus tôt. Les reliques sont **permanentes** et l'Œil ajoute jusqu'à **+10 dégâts par clic**, pour une pioche à 15 au maximum. C'est donc un **avantage permanent, acheté**, sur le classement manuel : du pay-to-win, même s'il est lent.
- Un « plafond commun de 3 🔮/jour » ne suffit pas : avec 3 essais, le VIP atteint ce plafond plus souvent (1,53 contre 0,90 🔮/jour).
- **Seule une règle neutre fonctionne** : **mêmes fragments pour tous**. Les combats VIP supplémentaires rapportent 0 🔮 (honorifiques : historique, statistiques, entraînement), ou bien tout le monde a le même nombre de combats récompensés.
- **Matchmaking asynchrone en population faible** : avec 5 joueurs actifs, beaucoup de défis expireront sans adversaire (24 h). Donner 3 défis par jour aux VIP occuperait la **file des défis ouverts**, au détriment des gratuits. C'est un argument de plus pour des combats VIP **non récompensés** et un plafond de défis **ouverts** commun.
- **Rétention** : un combat quotidien gratuit qui rapporte suffit comme rendez-vous ; les combats en plus relèvent du confort.

**Recommandation** :
- 1 combat **récompensé** par jour pour tous (3 🔮 au plus), ou garder les 3 de #126 pour tous ;
- VIP : 2 combats d'entraînement en plus, **sans fragment** ;
- jamais de fragments supplémentaires liés au VIP.

L'arbitrage entre 1 et 3 combats gratuits relève de #126/#129 (impact sur l'inflation des reliques). Je n'ai rien modifié.

## 7. Parrainage : audit et règles proposées

- **Existant (#99, inchangé)** : +1 🔮 au parrain quand le filleul atteint 10 blocs manuels validés, au plus 5 filleuls récompensés sur 7 jours glissants. Pas de limite à vie. Autoparrainage et cycles refusés, rattachement seulement à la création d'un **nouveau** compte. Admin : annulation, blocage.
- **Proposé pour le VIP (implémenté, OFF)** :
  - 7 jours au parrain par filleul validé ;
  - 7 jours au filleul (à confirmer) ;
  - seuil de **100 blocs manuels validés** (10 fois celui des fragments, plus dur pour des comptes jetables) ;
  - **5 filleuls récompensés à vie** (35 jours), cumul et prolongation, **sans renouvellement automatique** ;
  - plafond de 120 jours restants cumulés ;
  - au-delà du plafond, le parrainage reste compté (statut `capped`) et seuls les badges honorifiques restent possibles (question 4).
- **Anti-abus** :
  - il reprend tout #99 : compte nouveau seulement, pas d'autoparrainage, pas de cycle, blocage admin, annulation ;
  - un parrain bloqué ne reçoit rien (`blocked`) ;
  - un parrainage annulé n'est jamais récompensé ;
  - une seule décision par parrainage (clé primaire), dans une transaction ;
  - le seuil porte sur les blocs **validés par le serveur** (anti-bot #25/#91) ;
  - un droit attribué par erreur se révoque.
- **Badges honorifiques parrain/filleul (#38)** : non créés, car tout nouveau badge serait visible dans la liste des badges. Proposition : « Parrain » (1, 3 et 5 filleuls validés) et « Filleul » (atteindre le seuil), à ajouter au catalogue des badges au moment du GO, sans aucun bonus.

## 8. Fichiers, procédure de test

- Nouveaux : `server/vip.js`, `server/vipRoutes.js`, `public/admin/vip-admin.js`, `tools/balance/vip-pvp-130-sim.js`, `test/vip-130.test.js`, ce rapport.
- Modifiés : `server/index.js` (init, routes, appel inerte dans la sauvegarde), `server/previews.js` (fonctionnalité `vip_pass`, refus d'injection sans stock), `public/js/previews.js` (section d'aperçu, FR/EN/NL/ES), `public/admin/index.html`, `public/admin/admin.js`, `docs/admin-navigation.md`.
- Tests automatisés (`test/vip-130.test.js`), en HTTP réel sur une base temporaire :
  - périodes : cumul, prolongation, révocation ;
  - OFF : 404 identique, admin protégé, attribution refusée, achat refusé ;
  - privé :
    - droits de test seulement ;
    - idempotence par `requestId`, cumul 7 + 7 = 14 jours, plafond de jours cumulés ;
    - révocation, puis recalcul ;
    - injection d'articles refusée ;
  - récompense parrainage :
    - refusée sans GO, sans note, puis sans avant-première publique ;
    - **isolation** : empreintes des comptes, sauvegardes, classement et parrainages identiques avant/après ;
    - reset du bac à sable, journal en ajout seul ;
    - en public + GO : aucune rétroactivité, seuil de 100 blocs, **5 récompensés et 1 plafonné**, parrain 35 jours, filleul 7 jours, aucune identité exposée, fragments #99 inchangés ;
    - droit réel manuel : GO exigé ;
  - migration idempotente (redémarrage) ;
  - textes en 4 langues ;
  - espérances du simulateur.

## 9. Vérifications, limites, impact joueurs

- **Impact joueurs : aucun.** Les tables sont ajoutées, tout est OFF, aucun avantage n'est branché, aucune donnée existante n'est modifiée. Dans la sauvegarde, `vip.onSave` lit un réglage et s'arrête.
- Limites de la simulation PvP : la victoire est fixée à 50 % (un joueur fort gagnera plus) ; l'acceptation est une hypothèse ; les événements ponctuels (#56, #103) ne sont pas comptés ; les profils sont ceux de #49.
- Non fait, volontairement : badges parrain/filleul, branchement d'un avantage, paiement, e-mails VIP début/fin (à prévoir au branchement réel : « ton VIP commence / se termine dans 3 jours », via le SMTP #43).

## 10. Choix techniques faits seul

- **Avant-première #131 plutôt qu'un nouveau drapeau** : même garde que #132 (404 sans énumération, privé pour lody, reset isolé). Les droits de test ne se mélangent jamais aux droits réels (colonne `sandbox`).
- **Registre en jours plutôt qu'en dates de fin stockées** : les périodes sont recalculées depuis le registre. Une révocation est donc exacte, et l'historique complet se relit.
- **Activation de la récompense parrainage verrouillée** derrière l'avant-première publique et `referral_since = maintenant` : impossible d'attribuer de vrais jours par erreur, ou rétroactivement.
- **Seuil strictement postérieur** (`created_at > referral_since`) : un parrainage créé dans la même seconde que l'activation n'est pas compté.
- **Le filleul plafonné ne reçoit rien non plus**, pour une règle simple : une récompense par parrainage récompensé.

## 11. Décisions demandées au propriétaire

1. **« 7 jours chacun »** : (a) 7 jours au parrain **et** 7 jours au filleul par filleul validé, (b) 7 jours au parrain seulement ? Implémenté : (a), réglable. **Recommandation : (a)**, car le filleul découvre le VIP.
2. **Fragments du parrainage #99** (+1 🔮, seuil 10 blocs) : (a) les garder **en plus** du VIP, (b) les remplacer par le VIP au lancement, (c) les garder seulement pour les parrains sans VIP possible ? **Recommandation : (a)**, sans rien changer aujourd'hui.
3. **Seuil du filleul pour le VIP** : 100 blocs manuels validés (implémenté) ou autre ? **Recommandation : 100.**
4. **Au-delà de 5 filleuls** : (a) badges honorifiques seulement (recommandé), (b) rien, (c) jours réduits ?
5. **Rétroactivité bêta** : accorder les jours au 1 parrainage existant (filleul à ≥ 100 blocs : 7 + 7 jours) au lancement du VIP ? **Recommandation : oui, une seule fois**, par une attribution `compensation` tracée, au moment du GO.
6. **PvP** : (a) mêmes fragments pour tous, combats VIP en plus sans fragment (recommandé), (b) 1 combat gratuit et 3 VIP récompensés (pay-to-win, § 6), (c) 3 combats récompensés pour tous et rien de plus en VIP ?
7. **Matrice du § 5** : valides-tu le contenu « confort, personnalisation, suivi » et les exclusions ? **Recommandation : oui**, avec la capacité de pioche seulement après #129.
8. **Badges parrain/filleul (#38)** : les créer dès maintenant, visibles et sans bonus, avec le programme #99 actuel ? **Recommandation : oui**, c'est un petit ticket séparé.

## 11 bis. Classement

**Après lancement.** Rien à tester en jeu tant qu'aucune décision n'est prise. Un test facultatif est décrit au § 12.

## 12. Test fonctionnel facultatif (propriétaire)

1. Panel → 🧪 Avant-premières → carte « Pass VIP facultatif » : mode **PRIVÉ**, compte `lody`, note « test #130 », Appliquer.
2. Panel → 👑 Pass VIP : ID de ton compte, 7 jours, note « essai » → Attribuer. Attendu : « Attribué (TEST) : actif jusqu'au … ».
3. Dans le jeu (même compte) : bouton 🧪 Aperçu → section « 👑 Pass VIP (aperçu) ». Attendu : « VIP actif jusqu'au … (7 j restants) », puis « Aucun renouvellement automatique, aucun paiement » et « Aucun avantage n'est encore appliqué en jeu ». Rien d'autre ne change : pièces, pioche, classement.
4. Attribue 7 jours de plus → 14 jours restants. Révoque-en un → 7.
5. 🧪 Avant-premières → réinitialise le bac à sable de ton compte (retape `vip_pass`) → 0 attribution. Remets le mode **OFF**.

## 13. Reste à réaliser

Rien dans ce ticket sans tes réponses. Suites possibles, chacune dans un ticket séparé et après GO :
- badges parrain/filleul ;
- arbitrage PvP (#126) ;
- branchement « sans pub » et « ×2 sans visionnage » ;
- capacité de pioche après #129 ;
- e-mails VIP début et fin ;
- paiement par un Merchant of Record avec validation juridique, à ≈ 150–200 MAU.

## Intégration et déploiement (10/12/2026)

- Branche `feature/130-vip-parrainage` (`08b9152`) ; **SHA sur `develop` : `c628712`** (fusion `--no-ff` ; `develop` n'avait pas bougé depuis `8d5fd0f`, arbre identique à la branche testée).
- **Tests locaux** :
  - branche : `npm test` 1476/1478 au premier passage. Les 2 échecs :
    - `admin-ux-76d` : la nouvelle rubrique n'avait pas encore son aide, corrigé ;
    - `hud-sheets-108` : le test **échouait chaque jeudi**, car le rendu dépendait du jour réel. Bug du test indépendant de #130, corrigé en figeant le jour ;
  - puis `HOME=$(mktemp -d) npm test` (sans fichier de clé IA) **1478/1478** ;
  - release au SHA exact `c628712` : `npm ci` + `npm test` **1478/1478** ;
  - `node scripts/check-player-changelog.js` : 39 entrées valides, aucune ajoutée.
- **Migration sur une copie de la production** : démarrage `NODE_ENV=production` sur `prodcopy.sqlite`, `/health` ok, `/api/version` = `1.0.0+c628712`.
  - Empreintes (lignes + hachage de toutes les colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` et `referrals` **identiques** après démarrage et après un second démarrage (idempotence).
  - Seuls ajouts : 4 tables `vip_*` et 8 réglages par défaut, avec la récompense VIP OFF et 0 attribution. Copie supprimée.
- **Déploiement** :
  - `main` avancé en avance rapide `6dea225 → c628712` ;
  - `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261210-004408-pre-deploy-c628712.sqlite`, sans `npm ci` (lock inchangé), santé et version OK.
- **Vérifications après déploiement** :
  - dig.lodygames.com et dig.lodylands.com : 200 et `1.0.0+c628712` ;
  - `GET /api/me/vip` sans session : 401 ;
  - `journalctl -u dig` sans erreur ; `pragma quick_check` = ok ;
  - empreintes joueurs de la production **identiques** à la sauvegarde pré-déploiement ; `vip_grants` = 0, récompense OFF ;
  - Chromium headless sur la production, 1280×900 et 390×844 : aucune erreur console, aucun bouton 🧪 pour un invité.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 6dea225` + `sudo systemctl restart dig`. Les tables `vip_*` ajoutées sont inertes et peuvent rester.
- **GitHub Actions** : voir le commentaire du ticket (`node scripts/ci-status.js c628712`).

---

## Mise à jour du 18/12/2026 — exclusivités VIP (complément du propriétaire du 17/12)

### A. Ce que demandait le complément

Commentaire du 17/12 12:41 : prévoir des **possibilités exclusives VIP**, en particulier :
- un **canal d'attribution d'œufs réservé VIP** et des éditions éventuellement **100 % VIP** ;
- un sous-quota réglable dans le plafond global, la provenance, un contrôle d'éligibilité côté serveur et une attribution atomique.

Il demandait aussi d'**étudier** des activités, missions ou expéditions exclusives et des variantes cosmétiques, **sans pay-to-win**, avec possession conservée après l'expiration du VIP.

Le commentaire précisait : **aucune activation VIP, commercialisation, distribution ou quota définitif.**

### B. État réel

**Prêt et éteint.** Aucune route joueur ni bouton n'appelle ce canal. Rien n'est distribué, rien ne change pour les joueurs. L'édition fondatrice de #135 reste en brouillon avec sa répartition 10 / 4 / 3 / 3, proposée par toi le 17/12 à 16:27. Je ne l'ai pas modifiée : l'exemple 12/4/3/1 du commentaire de 12:41 était « non validé ».

Changelog joueur : aucun (`Changelog-joueur: aucun (canal VIP éteint, étude)`). Onglet Bientôt : aucune annonce, car le ticket interdit toute annonce publique du VIP sans GO.

### C. Ce qui a été codé (tout OFF)

- **`server/vip.js`**
  - `eligibility(userId, now)` : contrôle d'éligibilité **serveur**. Il relit le registre VIP à l'instant donné et ne fait jamais confiance au client. Résultat : éligible ou non, raison (`preview_off`, `not_vip`), droit de test ou réel, attribution VIP qui ouvre le droit, date de fin.
  - Nouveaux réglages :
    - `egg_channel_enabled = 0` : son activation exige **« GO » + note + avant-première `vip_pass` publique**, comme la récompense du parrainage ;
    - `egg_channel_per_edition = 1` : réglable de 1 à 5.
  - Le catalogue d'étude `BENEFITS` (panel 👑 Pass VIP) reçoit 4 lignes, toutes non branchées et non compétitives : `vip_egg_channel`, `vip_editions`, `exclusive_activities`, `cosmetic_variants`.
- **`server/creatures.js`** : `claimVipEgg(userId, editionId)`, qu'aucune route n'appelle. Ce que fait la fonction :
  - **une seule transaction** : éligibilité VIP, contrôles par joueur et émission (`mintEgg` de #135) ;
  - **sous-quota « vip » dans le plafond global** : il est vérifié par des mises à jour conditionnelles et n'emprunte jamais au minage. Une **édition 100 % VIP** est une édition dont tout le quota est sur `vip` (testé). Elle reste inaccessible au drop minage, qui refuse une édition sans quota minage ;
  - **anti pay-to-win** : la limite « œufs par joueur et par édition » du drop (1, tous canaux confondus) s'applique aussi au VIP. Le VIP **réserve un accès**, il ne donne jamais un œuf de plus que le gratuit. Un joueur qui a déjà un œuf de minage n'en reçoit pas de VIP, et inversement ;
  - **provenance** inscrite dans l'œuf (immuable par trigger #135) : canal `vip`, id de l'attribution VIP, fin du VIP, droit de test ou non, date. Clé d'idempotence `vip:<édition>:<joueur>:<n>` ;
  - **possession conservée** après l'expiration du VIP : rien ne reprend l'œuf (testé à J+8) ;
  - un **droit VIP de test** ne donne jamais un œuf réel (`vip_test_only`). Un compte en bac à sable « œufs » reçoit un œuf **synthétique** qui ne touche aucun compteur réel.
- **Panel 👑 Pass VIP** : le bandeau affiche maintenant « Canal d'œufs VIP OFF (défaut, aucune distribution autorisée) ».
- **Test** : `test/vip-eggs-130.test.js` (4 tests, base temporaire). Il couvre :
  - OFF par défaut et verrou GO ;
  - flux réel, provenance, unicité, limite tous canaux ;
  - expiration, puis épuisement du sous-quota (le 3ᵉ VIP pour 2 places restantes n'a rien) ;
  - édition 100 % VIP ;
  - droit de test et bac à sable.

### D. Étude — exclusivités sans pay-to-win

**Règle proposée** : une exclusivité VIP peut réserver un **accès**, une **apparence** ou un **confort**. Elle ne doit jamais donner plus de **quantité** ni de **puissance** que le gratuit, sur rien de ce qui compte au classement, en PvP ou dans les futurs combats de créatures.

**1. Canal d'œufs VIP.** Les créatures auront des stats et pourront un jour combattre (#135, vision long terme). Un œuf est donc une future unité de combat, pas seulement un objet de collection. Garde-fous proposés, dont les deux premiers sont codés :

| Garde-fou | État |
|---|---|
| Même pool de stats, compétences et variantes que les autres canaux | codé (même `mintEgg`, même éclosion) |
| Limite par joueur et par édition commune à tous les canaux (1) | codé |
| Sous-quota VIP petit : 3/20 = 15 % (ta proposition 16:27), ≤ 20 % recommandé | réglable, en brouillon |
| Pas de créature VIP plus forte, pas de variante dorée réservée VIP | règle d'édition (à valider) |

- Mode d'attribution (le code fournit la brique atomique ; l'interface viendra après le GO) :
  - (a) bouton « Réclamer » au premier arrivé ;
  - (b) **tirage à date fixe parmi les VIP actifs** à la clôture d'une période, plus juste quels que soient les fuseaux et les horaires ;
  - (c) automatique après X jours VIP cumulés.

  **Recommandation : (b).** Avec ≈ 150–200 actifs par mois et une conversion de 5–10 % (#123), on attend 8–20 VIP pour 3 œufs.
- **Éditions 100 % VIP** : seulement des **variantes cosmétiques** d'une espèce existante (même base de stats : couleur, coquille, cadre de carte, effet d'éclosion). Elles n'existeraient qu'après la mécanique de combat ou d'exposition de #135. Jamais une espèce exclusive plus forte.

**2. Activités, missions et expéditions exclusives** (rien de codé) :

| Idée | Récompense admise | Verdict |
|---|---|---|
| Expédition VIP de créatures (temps réel, 1/jour) | cosmétique (décor, titre, cadre) | proposé si la récompense reste cosmétique |
| Mission quotidienne VIP en plus | badge ou décor, **pas** de pièces, fragments ni coffres | proposé, honorifique seulement |
| Défi saisonnier VIP (« Mineur fidèle ») | badge de saison, pseudo animé | proposé |
| Expédition VIP donnant XP ou stats aux créatures | — | **exclu** (puissance de combat) |
| Mission VIP donnant fragments, gemmes, points de saison | — | **exclu** (déjà exclu au § 5) |

**3. Variantes cosmétiques** (pistes, toutes sans effet de jeu) :
- **village** (#136) : thème de sol, décorations, clôtures, lumière de nuit ;
- **incubateur** : habillage visuel uniquement, jamais plus rapide ni avec plus d'emplacements ;
- **cartes de collection** (#137) : cadre holographique, dos de carte VIP ;
- **profil** : bannière, cadre d'avatar, couleur de pseudo distincte des pionniers (#119), badge « Soutien » ;
- **œuf** : coquille décorée.

**4. Après l'expiration du VIP** (proposition) :
- **ce qui a été acquis est conservé** et reste affiché : œuf, créature, décor posé, badge, cadre gagné ;
- **les services s'arrêtent** : accès au canal VIP, nouvelles réclamations, missions ou expéditions VIP en cours de période, sans pénalité sur ce qui est commencé.

Pas de « location » d'un cosmétique qui disparaîtrait : cela ressemblerait à une perte et inciterait à renouveler sous pression.

**5. Répartition d'une édition (exemple, rien de validé)** :

| Répartition | VIP | Lecture |
|---|---|---|
| 12 / 4 / 3 / 1 (commentaire 12:41) | 15 % | plus de minage, 1 seul œuf d'événement |
| 10 / 4 / 3 / 3 (proposition 16:27, en brouillon #135) | 15 % | équilibre minage / événements |

Dans les deux cas, le minage reste le premier canal (≥ 50 %), ce que je recommande pour toute édition hors « 100 % VIP cosmétique ».

### E. Décisions demandées (nouvelles, à ajouter aux 8 questions du § 11)

9. **Règle générale** : « le VIP réserve un accès ou une apparence, jamais plus de quantité ni de puissance ». **Recommandation : oui.**
10. **Limite d'œufs par joueur et par édition commune à tous les canaux**, VIP compris (codé, réglable) : la garder ? **Recommandation : oui.**
11. **Mode d'attribution du canal VIP** : (a) premier arrivé, (b) tirage à date fixe parmi les VIP actifs, (c) automatique après X jours VIP. **Recommandation : (b).**
12. **Éditions 100 % VIP** : seulement des variantes cosmétiques d'une espèce existante, jamais plus fortes, et pas avant la mécanique de combat ou d'exposition #135 ? **Recommandation : oui.**
13. **Possession après expiration** : tout ce qui est acquis est conservé, et seuls les accès ou services s'arrêtent ? **Recommandation : oui.**
14. **Activités VIP** : récompenses cosmétiques ou honorifiques seulement, aucune XP ou stat de créature ? **Recommandation : oui.**

Rien ne sera activé, annoncé ni distribué sans un GO spécifique, conformément au complément du 17/12.

### F. Intégration et déploiement (18/12/2026)

- Branche `feature/130-vip-parrainage` (`12b5d7d`, `origin/develop` fusionné avant). **SHA sur `develop` : `9ed0ec1`**, dont l'arbre est identique à la branche testée.
- **Tests locaux** :
  - branche `HOME=$(mktemp -d) npm test` (sans clé IA) : **1655/1655** ;
  - release au SHA exact `9ed0ec1` (`npm ci` + `npm test`) : **1655/1655** ;
  - `check-player-changelog` : 57 entrées valides, aucune ajoutée.
- **GitHub Actions** : `develop` 9ed0ec1 **success** (run 50265913674), branche 12b5d7d **success** (run 50265913745).
- **Migration sur une copie de la production** : 2 démarrages `NODE_ENV=production`, `/health` ok, version `1.0.0+9ed0ec1`.
  - Empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `referrals`, `creature_eggs` et `creature_edition_channels` **identiques**.
  - Seul ajout : 2 réglages `egg_channel_enabled = 0` et `egg_channel_per_edition = 1`. Copie supprimée.
- **Déploiement** :
  - `main` avancé en avance rapide `f8d53e6 → 9ed0ec1` (8 commits, dont l'étude #147 déjà intégrée dans `develop`, sans rien activer) ;
  - sauvegarde vérifiée `~/backups/dig/dig-20261218-103854-pre-deploy-9ed0ec1.sqlite`.
- **Vérifications après déploiement** :
  - 2 domaines → 200 et `1.0.0+9ed0ec1` ; `/api/me/vip` sans session → 401 ;
  - journal sans erreur, `quick_check` = ok ;
  - empreintes joueurs **identiques** à la sauvegarde pré-déploiement ;
  - `beta-flags-audit` : `vip_pass` toujours **off** et `creatures` en privé `lody`, comme avant : aucun drapeau changé.
  - Non fait : essai Chromium, car seule une ligne de texte du panel admin a changé (`node --check` ok).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep f8d53e6` + `sudo systemctl restart dig`. Les 2 réglages ajoutés sont inertes.
- **Test fonctionnel** : aucun en jeu, car rien n'est visible pour les joueurs. Dans le panel 👑 Pass VIP, le bandeau affiche « ⛔ Canal d'œufs VIP OFF » et le tableau des avantages contient les 4 nouvelles lignes d'étude (non branchées).
- Classement : **Après lancement.**
