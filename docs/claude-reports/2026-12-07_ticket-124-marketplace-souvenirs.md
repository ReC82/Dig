# Ticket #124 — Marketplace des souvenirs mensuels entre joueurs : étude

Ticket : #124 — [Idée future] Marketplace des souvenirs mensuels entre joueurs
Lien : https://github.com/ReC82/Dig/issues/124 — branche `docs/124-etude-marketplace-souvenirs`.

## Session du 07/12/2026 (DIGORCH)

Demande du propriétaire (corps du ticket, 07/12) : *étude future uniquement*, en complément des
échanges directs #93 ; comparer trois variantes, étudier monnaie, frais, prix, liquidité, inflation
(#49), bonus permanents (#81), pay-to-win, multi-comptes, séquestre atomique, annulation, historique,
quantités et conservation du dernier exemplaire ; vérifier l'état réel des doubles #93 ; **ne pas
modifier les probabilités ; aucun lancement, annonce publique ni changement d'économie.**

### 1. État réel

**Étude écrite seulement, intégrée dans `develop`, non déployée : aucun changement du jeu.** Aucun
code, aucune table, aucun réglage, aucune annonce, aucune probabilité modifiée. Rien à tester en jeu.
Pas d'entrée de changelog joueur (`Changelog-joueur: aucun (étude, aucun changement visible)`).

Classement : **Après lancement.** Dépendance : **#93** — les échanges directs doivent d'abord être
ouverts et observés (ils sont OFF) ; la marketplace réutiliserait leur moteur.

### 2. État réel des doubles #93 en production (relevé du 07/12, base lue en lecture seule)

| Élément | Valeur |
|---|---|
| Comptes | 8 |
| `duplicates_enabled` | **1** (depuis le 04/12), barème par défaut 0,05 × chance de l'objet, 3 exemplaires au plus |
| `trades_enabled` | **0** (fermé) ; règles d'éligibilité enregistrées : compte ≥ 7 j, ≥ 500 blocs validés, 5 propositions en attente, 10 échanges / 24 h, propositions 48 h |
| Règles par événement/objet (`souvenir_dup_rules`) | aucune (barème par défaut) |
| Doubles existants (`souvenir_copies`) | **1** — Noël 2026, 1 joueur, 1 type, créé le 07/12 à 12:45 UTC (le premier depuis l'activation) |
| Propositions d'échange (`souvenir_trades`) | **0** |
| Découvertes Noël 2026 | 42 trouvailles, 5 joueurs, 22 types distincts sur 31 |
| Découvertes Novembre 2026 | 10 trouvailles, 2 joueurs, 9 types |
| Pièces des joueurs | ≈ 397 000 au total ; le 1ᵉʳ compte en détient ≈ 49 %, les deux suivants ≈ 46 % ; trois comptes ont moins de 1 000 |

Constat principal : **il n'y a aujourd'hui pratiquement rien à vendre et presque personne pour
acheter.** Un marché sans offre ni demande affiche des étals vides et des prix arbitraires : la
marketplace n'a de sens qu'avec davantage de joueurs et de doubles en circulation (voir § 3.7).
Les probabilités n'ont pas été touchées par cette étude.

### 3. Analyse, point par point

#### 3.1 Les trois variantes demandées

| Variante | Pour | Contre |
|---|---|---|
| **A. Vente de tous les mois** (en cours + archives) | Le plus simple à expliquer ; liquidité maximale | Pendant le mois, acheter remplace chercher : la boucle principale (miner pour découvrir) s'affaiblit, et les comptes riches achètent tout de suite les bonus permanents du mois → effet pay-to-win en pièces dès le 1ᵉʳ jour |
| **B. Archives uniquement** (mois terminés) | Le mois en cours reste une chasse ; donne une seconde chance aux absents et aux nouveaux | Pendant le mois, aucun moyen de compléter sa collection (si les échanges restent fermés) |
| **C. Échanges #93 pendant le mois + vente des archives** | Le mois en cours reste une chasse, avec l'entraide par échange (objet contre objet, sans monnaie) ; les archives deviennent accessibles contre des pièces | Deux mécanismes à expliquer (mais ils sont séparés dans le temps : « ce mois-ci on échange, après on vend ») |

**Recommandation : C.** C'est la seule variante qui ne remplace pas la découverte du mois par un
achat, et elle prolonge la valeur des doubles une fois le mois fini. Elle suppose que les échanges #93
soient d'abord ouverts.

#### 3.2 Monnaie

**Pièces (hypothèse du propriétaire) : recommandé.** Elles se gagnent en jouant, existent déjà au
centime côté serveur (`server/wallet.js`, #113) et n'ont aucun lien avec l'argent réel. Exclus sans
décision explicite (rappel du ticket) : argent réel, gemmes, fragments ; objets de la collection
hebdomadaire, trophées #100, badges.

Limite à connaître : le solde des pièces dépend énormément de la profondeur (de quelques centaines à
près de 200 000 aujourd'hui). Un prix fixe est négligeable pour un joueur et hors de portée d'un autre ;
c'est pourquoi des fourchettes ajustables (§ 3.4) et un suivi de calibrage (#49 / #123) sont nécessaires.

#### 3.3 Frais comme puits économique

Une vente seule ne crée ni ne détruit de pièces : elle les déplace d'un joueur à l'autre. Une
**commission prélevée sur le vendeur et détruite** en fait un puits net (bon pour l'inflation #49) et
rend moins rentable le blanchiment entre deux comptes.

**Recommandation : 10 % retenus au vendeur à la vente, détruits ; aucun frais de mise en vente** (pas de
perte si l'objet ne se vend pas). Réglable dans le panel (0–25 %).

#### 3.4 Prix libres ou encadrés

Prix totalement libres = deux risques : transfert de fortune entre comptes d'une même personne (un
commun vendu 100 000 à son second compte) et prix absurdes sur un marché minuscule.

**Recommandation : prix libre dans une fourchette par rareté**, fixée par l'admin. Ordre de grandeur
**indicatif, à calibrer avant toute ouverture** (décision d'économie du propriétaire) :

| Rareté | Plancher | Plafond |
|---|---|---|
| Commun | 500 | 5 000 |
| Peu commun | 1 000 | 10 000 |
| Rare | 2 500 | 25 000 |
| Épique | 5 000 | 50 000 |
| Légendaire | 10 000 | 100 000 |

Affichage d'aide : prix médian des 5 dernières ventes du même type (si au moins 3 ventes), pour
découvrir les prix sans les imposer.

#### 3.5 Liquidité

Offre = uniquement les doubles (§ 3.9), créés au barème 0,05 × chance de l'objet, au plus 3 par type et
par joueur : **l'offre restera rare par construction** — c'est voulu (le ticket interdit de modifier les
probabilités, et la rareté donne leur valeur aux souvenirs). Un seul double existe en production après
trois jours. Conséquence : un écran de marché ouvert aujourd'hui serait vide. Il faut un seuil
d'ouverture (décision 7) et, à l'ouverture, une présentation « offres du moment » plutôt qu'un catalogue
complet plein de cases vides.

#### 3.6 Inflation (#49)

- La marketplace ne crée aucune pièce ; avec la commission détruite elle est **légèrement
  déflationniste**.
- Elle donne en revanche un **usage** aux gros soldes accumulés (aujourd'hui sans grand débouché) :
  c'est l'effet recherché d'un puits, mais il concentre les souvenirs chez les plus riches. Les garde-fous
  § 3.7 (n'acheter que des types non possédés, plafonds par jour) limitent cette concentration.
- Les fourchettes doivent suivre l'évolution des soldes : revue à chaque audit économique (#49/#123),
  jamais de baisse silencieuse des prix sans annonce.

#### 3.7 Bonus permanents (#81) et pay-to-win

Un souvenir mensuel donne un bonus permanent (pièces, dégâts selon le jour, etc.) et **le cumul n'est
plus plafonné depuis le 06/12**. Acheter un souvenir revient donc à **acheter un bonus permanent avec
des pièces**. Ce n'est pas du pay-to-win en argent réel (pièces gagnées en jeu, aucun achat en euros),
mais c'est un avantage « riche → plus riche ».

Points d'appui déjà en place : un double ne multiplie jamais son bonus (#93) ; le classement saisonnier
se fonde sur les blocs détruits manuellement (#73/#118), pas sur les pièces.

Point sensible : les souvenirs à effet **dégâts** accélèrent la destruction manuelle des blocs, donc la
**vitesse au classement**. Les acheter influerait indirectement sur la compétition (et sur les
concours entre collègues).

**Recommandations :**
1. L'acheteur ne peut acheter qu'un **type qu'il ne possède pas encore** (pas de spéculation, pas de
   stock : la marketplace sert à compléter sa collection).
2. **V1 : souvenirs à effet de dégâts exclus de la vente** (toujours échangeables objet contre objet) ;
   seuls les bonus de pièces et les souvenirs sans effet compétitif sont vendables. À revoir après
   observation (décision 6).
3. Plafond : 3 achats par joueur et par 24 h, 5 annonces actives par vendeur.

#### 3.8 Protection multi-comptes

Reprendre l'éligibilité #93 déjà codée (`souvenirInventory.eligibility`) : compte ≥ 7 jours, ≥ 500
blocs validés, aucune suspension anti-bot active, vendeur ≠ acheteur. Ajouter :
- fourchettes de prix (§ 3.4) : le transfert de pièces possible entre deux comptes est borné par le
  plafond de la rareté, moins 10 % détruits ;
- **alerte admin** (sans sanction automatique) : même paire vendeur/acheteur plus de 2 fois en 30 jours,
  acheteur créé moins de 14 jours avant, vente systématique au plafond ;
- journal consultable dans la fiche joueur admin ; le retour arrière admin (§ 3.10) répare un abus avéré.

Aucune règle de détection n'affirme « ce sont deux comptes de la même personne » : ce sont des signaux
à examiner, comme pour l'anti-bot.

#### 3.9 Quantités et dernier exemplaire

- Seuls les **doubles** (`souvenir_copies`) sont vendables ; la découverte d'origine
  (`monthly_event_finds`) ne l'est jamais. **Le dernier exemplaire est donc toujours conservé** par
  construction, ainsi que son bonus.
- Une annonce = un exemplaire. Vendable = total − 1 − réservés (même règle que l'échangeable #93).
- Côté acheteur, l'objet compte comme possédé (déjà le cas pour un objet reçu par échange : il n'est
  jamais « redécouvert ») ; il n'en crée aucun double et ne débloque aucun tirage supplémentaire.
- Les doubles ne sont jamais créés par la marketplace : le plafond « doubles créés par joueur et par
  type » de #93 reste intact (acheter puis revendre ne permet pas de refarmer).

#### 3.10 Séquestre atomique, annulation, historique

**Mise en vente** : l'exemplaire est réservé (comme `trade_id` aujourd'hui) — il ne peut plus être
échangé ni revendu ailleurs ; le bonus du vendeur n'est pas touché (c'est un double).

**Achat** : une seule transaction SQLite (`db.runTransaction`, le même mécanisme que les échanges #93 et
la boutique de coffres) : annonce toujours `active` et à la bonne version → éligibilité → solde de
l’acheteur ≥ prix → débit au centime dans sa sauvegarde via `server/wallet.js`, révision de sauvegarde incrémentée (comme les crédits serveur des missions #68) →
l'exemplaire change de propriétaire → la vente est enregistrée. Tout ou rien ; double clic ou deux
acheteurs simultanés → un seul gagne (409 pour l'autre), rien n'est débité deux fois (`request_id`
unique).

**Paiement du vendeur** : recommandé par une **caisse** (« produit de vente à encaisser ») que le
vendeur encaisse lui-même par une action serveur, plutôt que d'écrire dans sa sauvegarde pendant qu'il
joue peut-être sur un autre appareil (évite tout conflit avec sa sauvegarde automatique). Prix − 10 %,
au centime.

**Annulation** : le vendeur retire son annonce à tout moment avant l'achat → exemplaire libéré. Expiration
automatique après 7 jours. Désactivation admin → toutes les annonces fermées, exemplaires libérés, rien
supprimé (même comportement que la coupure des échanges #93). Aucune annulation après achat côté joueur.

**Retour arrière admin** (abus avéré) : possible seulement si l'exemplaire est toujours chez l'acheteur
et que la caisse du vendeur n'a pas été encaissée ; sinon l'admin voit le blocage et décide manuellement.

**Historique** : la provenance existante (`souvenir_copy_log`) gagne « acheté le … » / « vendu le … » ;
nouveau registre des ventes (prix, frais, dates, sans exposer les pseudos aux autres joueurs) ; journal
admin. Rien n'est supprimé.

### 4. Plan d'implémentation proposé (non commencé — sur décision du propriétaire seulement)

Prérequis : décisions § 6 ; échanges #93 ouverts et observés au moins deux semaines.

| Lot | Contenu | Données |
|---|---|---|
| M1 — Serveur derrière drapeau OFF | Tables ajoutées seulement (`souvenir_listings`, `souvenir_sales`, `souvenir_proceeds`), réglages (`market_enabled=0`, commission, fourchettes, plafonds), moteur (mettre en vente, retirer, acheter, encaisser, expirer, retour arrière), API refusant tout tant que OFF ; tests de concurrence (double achat, achat/retrait simultanés, solde insuffisant, version périmée, désactivation pendant l'achat) | Ajout de tables, idempotent ; ajout aux états #75/#90 |
| M2 — Admin | Carte « Souvenirs — marché » : ON/OFF, commission, fourchettes, plafonds, liste des ventes, alertes, retour arrière | — |
| M3 — Interface joueur | Fiche du souvenir : « Mettre en vente » (doubles d'archives seulement) ; onglet « Marché » des archives : offres du moment, filtres « me manque » ; caisse à encaisser ; FR/EN/NL/ES (+IT) | — |
| M4 — Ouverture | Sur accord écrit du propriétaire, entrée de changelog joueur à ce moment-là | — |

Charge estimée : M1 ≈ 1 session, M2 + M3 ≈ 1 à 2 sessions.

### 5. Choix faits seul pour cette étude

- Aucune ligne de code ni réglage : le ticket l'interdit explicitement (« étude future uniquement »).
- Relevé de production en lecture seule (`sqlite3 -readonly`), chiffres agrégés sans pseudo.
- Fourchettes de prix données comme ordre de grandeur, pas comme proposition à publier.

### 6. Décisions demandées au propriétaire

1. **Variante** : A (tout vendre), B (archives seules) ou C (échanges #93 pendant le mois + vente des
   archives) ? — **Recommandation : C.**
2. **Monnaie** : pièces ? — **Recommandation : oui, pièces seulement** (ni gemmes, ni fragments, ni argent réel).
3. **Commission** : 10 % au vendeur, détruits, pas de frais de mise en vente ? — **Recommandation : oui.**
4. **Prix** : libres dans une fourchette par rareté fixée dans le panel (valeurs à calibrer avec #49/#123) ? — **Recommandation : oui.**
5. **Acheteur** : seulement des types qu'il ne possède pas encore ? — **Recommandation : oui.**
6. **Souvenirs à effet de dégâts** : exclus de la vente en V1 (échangeables seulement) ? — **Recommandation : oui**, réexaminer après observation.
7. **Seuil d'ouverture** : échanges #93 ouverts depuis ≥ 2 semaines, ≥ 20 joueurs actifs sur 7 jours, ≥ 30 doubles d'archives en circulation ? — **Recommandation : oui** (sinon marché vide).
8. **Calendrier** : lancer le lot M1 (serveur derrière drapeau OFF) maintenant, ou attendre l'ouverture des échanges #93 ? — **Recommandation : attendre #93.**

### 7. Éléments restant à réaliser

Tout le plan § 4, sur décision. Rien n'est à tester en jeu aujourd'hui.

### 8. Vérifications

- Relevé de production en lecture seule ; aucune écriture dans `/home/ubuntu/Dig`.
- `node scripts/check-player-changelog.js` : 38 entrées valides (aucune ajoutée : étude).
- **Tests locaux** : `npm test` complet sur `develop` `6cba8dd` (étude fusionnée) : **1421/1421**.
- **GitHub Actions** : run `develop` `6cba8dd` **success** — https://github.com/ReC82/Dig/actions/runs/47898161331
- **Version servie** : inchangée (`1c2ac39`, #125) — **aucun déploiement**, un document seul ne change pas le jeu.

### 9. SHA et procédure de « test »

- Branche `docs/124-etude-marketplace-souvenirs`, commit `a00db49` ; **`develop` `6cba8dd`**.
- Rien à tester en jeu : lire ce document et répondre aux 8 décisions du § 6 dans le ticket.
