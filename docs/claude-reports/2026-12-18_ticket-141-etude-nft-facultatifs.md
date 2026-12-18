# Ticket #141 — [P1][Étude] NFT facultatifs — créatures, collections, wallets et architecture de mint

Lien : https://github.com/ReC82/Dig/issues/141 — tickets liés : #135 (créatures, œufs fossilisés), #55 (étude NFT
de pioches, 03/11), #93 (doublons et échanges), #130 (VIP), #27 (concours, droit belge), #43/#125 (récupération de
compte), #104 (liaison Discord, modèle de liaison facultative).

## Session du 18/12/2026 (DIGORCH) — étude de faisabilité et architecture

### 1. État réel

**Étude livrée (ce rapport), intégrée dans `develop`, non déployée : rien ne change dans le jeu.**
Le GO du propriétaire du 17/12 couvre l'étude et l'anticipation d'architecture, **pas de mint réel** : aucun
contrat déployé (ni réseau principal ni réseau de test), aucun wallet créé, aucune transaction, aucun appel à
un nœud RPC, à IPFS ou à un fournisseur de wallet, aucune dépense, aucune ligne de code, aucun drapeau, aucune
table. Les montants sont des **ordres de grandeur** (connaissances à mi-2026) à revérifier au lancement d'un POC.

Classement : **Après lancement** (le MVP public n'en a aucun besoin ; NFT = exception de la politique bêta #139,
jamais activée sans décision spécifique).

**Conclusion courte.**

1. **Faisable techniquement**, sur une couche 2 EVM à frais faibles (Base ou Polygon PoS), avec un contrat
   **ERC-721 standard non évolutif** (OpenZeppelin), un mint « **à la demande, par bon signé** » (EIP-712) payé
   ou sponsorisé, une liaison de wallet par signature (SIWE / EIP-4361) et un **état de mint idempotent réconcilié
   avec la chaîne**.
2. **Le modèle de données #135 est déjà prêt** (UUID stable, édition, numéro, provenance, identité immuable par
   triggers, données dynamiques séparées, journal en ajout seul) : **rien à ajouter au MVP #135** pour garder la
   porte ouverte. Deux petits verrous #135 sont à décider (§ 9, questions 6 et 7).
3. **La vraie difficulté n'est pas technique** : dès qu'un NFT est transférable et que la créature a un effet de
   jeu (combats, expéditions futures), **acheter une créature sur un marché secondaire devient du pay-to-win** et
   pousse au farming par bots. Il faut trancher **ce que le jeton représente** (§ 4.3, question 1).
   Recommandation : **certificat de provenance cosmétique** dans un premier temps ; l'usage en jeu reste au compte.
4. **Juridiquement** : uniques, numérotés, **gratuits** (pas de vente primaire), non aléatoires à l'achat, sans
   promesse de valeur, 18 ans et plus, non-custodial → risque contenu ; **vente, garde de clés, tirage payant ou
   séries identiques** → risque élevé (MiCA, jeux de hasard, consommateur). Avis juridique écrit avant tout réseau
   principal.
5. **Audience** : 8 comptes en production aujourd'hui. Les seuils proposés par #55 (≥ 500 joueurs actifs par saison
   thématique, avis juridique) restent valables avant toute mise en réseau principal.

### 2. Point de départ vérifié (`origin/develop` = `8910437`, production `d6cb0ef`)

| Élément existant | Où | Ce qu'il apporte au NFT |
|---|---|---|
| `creature_eggs` / `creatures` : `uuid` (UUID v4, clé primaire), `edition_id`, `serial`, `species_id`, `channel`, `original_owner_id`, `provenance` (JSON), `mint_key` | `server/creatures.js` (#135) | Identité stable hors chaîne, mappable 1↔1 vers un jeton ; l'œuf et la créature portent le **même numéro** |
| Triggers `trg_creatures_immutable`, `trg_creature_eggs_immutable` (`RAISE(ABORT)`), `…_real_no_delete` | idem | Les métadonnées « de naissance » (espèce, sexe, rareté, variante, stats, compétences) ne peuvent plus changer : elles peuvent être figées sur IPFS sans risque de divergence |
| Données dynamiques séparées : `owner_id`, `level`, `xp`, `stamina`, `nickname` | idem | Restent **hors chaîne** (modèle hybride demandé) |
| Unicité `(scope, synthetic, edition_id, serial)` ; plafond global + sous-quotas par canal en mises à jour conditionnelles ; `mint_key` idempotent | `mintEgg()` | Plafond d'édition = futur `maxSupply` du contrat ; aucun doublon possible côté serveur |
| `scope = 'sandbox'` et `synthetic = 1` (bac à sable #131) | idem | **Jamais mintables** : règle à coder dans le futur module NFT |
| `creature_ops` (journal en ajout seul, `request_id` idempotent), `creature_audit` | idem | Modèle à reprendre pour le journal NFT |
| Liaison de compte externe facultative, historique anti-abus, désactivée par défaut | `server/xLink.js` (#51), Discord (#104) | Gabarit de `wallet_links` / `wallet_link_history` |
| Tests | `test/creatures-135.test.js` (identité immuable, idempotence, concurrence d'éclosion) | Les invariants dont dépend le NFT sont déjà verrouillés par des tests |

Production (lecture seule, agrégats) : 8 comptes, **0 œuf**, 0 créature ; édition `fondatrice` plafond 20, statut
`draft`, palier 250 m ; drop réel OFF.

### 3. Comparaisons techniques

#### 3.1 Standards de jeton

| Standard | Usage | Pour Dig | Verdict |
|---|---|---|---|
| **ERC-721** | un jeton = un objet unique | une créature (numéro unique, stats propres) | **Retenu pour les créatures** |
| ERC-721A (Azuki) | mint groupé moins cher | utile pour des mints par lots ; nos mints sont unitaires | Inutile |
| **ERC-1155** | plusieurs types, chacun en N copies | souvenirs / collections avec doublons (#93) | Techniquement adapté, **juridiquement risqué** : N copies identiques = « série » interchangeable (MiCA, § 6). À n'utiliser qu'avec 1 copie par id (alors autant ERC-721) |
| ERC-5192 (« soulbound » minimal) | jeton non transférable | variante « certificat lié au compte » | Option si le propriétaire veut un NFT **non échangeable** (§ 4.3, option S) |
| ERC-2981 | redevances de revente | — | **Non** : percevoir des redevances = revenus d'un marché secondaire qu'on encourage ; non garanti par les places de marché |
| ERC-4906 | évènement « métadonnées mises à jour » | si un jour une image dynamique (niveau) | Non en v1 : métadonnées figées |
| EIP-712 | signature de données typées | **bon de mint** signé par le serveur | Retenu |
| EIP-4361 (SIWE) | « Se connecter avec Ethereum » | **preuve de possession** d'une adresse | Retenu |
| ERC-1271 / ERC-6492 | signatures de wallets « contrats » (Safe, Coinbase Smart Wallet) | sans eux, ces wallets ne peuvent pas se lier | À supporter (bibliothèque `viem` les gère) |

#### 3.2 Réseaux

Frais = ordre de grandeur pour un mint ERC-721 (~100–150 k gas) à mi-2026, très variables.

| Réseau | Type | Frais mint | Finalité (sûre) | Wallets mobiles | Remarques | Verdict |
|---|---|---|---|---|---|---|
| Ethereum (L1) | PoS | 0,5–20 € | ~13 min (finalized) | tous | trop cher pour un objet gratuit | Exclu |
| **Base** | L2 optimiste (OP Stack, Coinbase) | < 0,01–0,05 € | quelques s (souple) ; ~15–30 min (« finalized » côté L1) | MetaMask, Coinbase Wallet, Rainbow… | séquenceur centralisé ; très bonne ergonomie mobile ; test : Base Sepolia | **Recommandé (1er choix)** |
| **Polygon PoS** | sidechain/PoS (POL) | < 0,01–0,05 € | ~ quelques s ; réorganisations historiques plus fréquentes, finalité par checkpoints (minutes) | tous | écosystème NFT jeu ancien ; test : Amoy | **Alternative** |
| Arbitrum One | L2 optimiste | < 0,05 € | comme Base | tous | équivalent technique | Alternative |
| Immutable zkEVM | L2 dédiée jeu | sponsorisé par la plateforme | rapide | wallet maison (Passport) | dépendance forte à une plateforme et à ses règles | Non (verrouillage) |
| Solana | non-EVM | < 0,01 € (NFT compressés : fractions de centime) | ~13 s (finalized) | Phantom, Solflare | autre pile (Metaplex), hors exigence EVM | Hors périmètre |
| Aucune chaîne | certificat signé hors chaîne | 0 | — | — | voir option « 0 » de #55 | Option de repli |

Critère décisif pour Dig : **ergonomie mobile portrait** et **coût nul ou quasi nul pour le joueur** → Base, puis
Polygon PoS. Le choix final se fait au POC (mesure réelle des frais et des retours de deep link).

#### 3.3 Garde des clés (custody)

| Modèle | Description | Risques | Verdict |
|---|---|---|---|
| **Non-custodial** (MetaMask, Rainbow, Coinbase Wallet, Trust… via injection ou WalletConnect/Reown) | le joueur détient seul ses clés ; Dig ne voit qu'une adresse et des signatures | onboarding plus dur ; perte de wallet = perte du jeton | **Recommandé** |
| Wallet intégré tiers (MPC / comptes abstraits : Privy, Web3Auth, Coinbase Smart Wallet, Passport…) | wallet créé par e-mail/passkey | dépendance et coût d'un fournisseur, données personnelles chez un tiers, qualification juridique à vérifier | Option ultérieure, après POC |
| **Custodial** (Dig garde les clés pour le joueur) | Dig détient les jetons | **service de conservation de crypto-actifs** (MiCA/FSMA), cible de piratage, responsabilité | **Exclu** |

### 4. Architecture hybride proposée (non implémentée)

#### 4.1 Principes

1. **Dig reste jouable intégralement sans wallet.** Le module NFT est un module séparé (`server/nft*.js`), derrière
   un drapeau `nft` OFF, qui **lit** les tables #135 et n'y écrit jamais l'identité. Aucune dépendance blockchain
   dans le chemin du minage, de la sauvegarde ou de l'éclosion. Panne RPC = le jeu continue.
2. **Identité hors chaîne, propriété miroir sur la chaîne.** La base Dig reste la source de vérité de l'identité
   et des données dynamiques ; la chaîne est la source de vérité de **la propriété du jeton** une fois minté.
3. **Jamais de clé privée de joueur**, jamais de phrase secrète demandée, jamais de garde.
4. **Une créature = au plus un jeton, pour toujours** (même après burn : pas de re-mint d'un autre identifiant).
5. **Le mint ne change rien au jeu** : aucune stat, aucun bonus, aucun accès supplémentaire (« sans avantage
   gameplay »).

#### 4.2 Données (tables futures, migration additive et idempotente le jour du POC)

```
wallet_links          (user_id PK, address UNIQUE, chain_family 'evm', linked_at, last_proof_at, status)
wallet_link_history   (id, user_id, address_hash, action link|unlink|replaced, at, reason)   -- ajout seul ; adresse hachée après déliaison (RGPD)
wallet_nonces         (nonce PK, user_id, purpose link|mint, expires_at, used_at)             -- usage unique, 10 min
nft_contracts         (id, chain_id, address, standard, family 'creature', edition_id, max_supply, status draft|testnet|live|paused, deployed_tx)
nft_tokens            (asset_kind 'creature', asset_uuid UNIQUE, contract_id, token_id,
                       state, to_address, voucher_hash, voucher_expires_at, tx_hash, block_number, block_hash,
                       confirmations, chain_owner, chain_owner_user_id, synced_at, created_at,
                       UNIQUE(contract_id, token_id))
nft_events            (id, contract_id, tx_hash, log_index, block_number, block_hash, kind Transfer|…, from, to, token_id, removed, UNIQUE(tx_hash, log_index))  -- ajout seul
nft_ops               (id, user_id, kind, request_id UNIQUE(user_id, request_id), asset_uuid, payload, result, at)  -- ajout seul
```

- **Mapping unique** : `asset_uuid UNIQUE` (une créature → un jeton) et `UNIQUE(contract_id, token_id)` (un jeton →
  une créature), plus `(chain_id, address)` unique dans `nft_contracts`.
- **`token_id` déterministe** : `token_id = serial` dans un contrat par édition (fondatrice : 1…20), ou
  `edition_index × 1 000 000 + serial` dans un contrat unique « Dig Creatures ». Le contrat refuse de minter un
  `token_id` existant (`_mint` d'ERC-721) → **doublon impossible même si le serveur se trompe**.
- `maxSupply` du contrat = plafond de l'édition, **gravé au déploiement** → impose de **verrouiller le plafond
  #135** avant tout déploiement (question 6).
- Aucun champ ajouté à `creatures` ni à `creature_eggs` : l'état NFT vit à côté (pas de dépendance, pas de
  migration de la table #135).

#### 4.3 Ce que représente le jeton — décision produit centrale

| Option | Le jeton… | Usage en jeu après transfert | Pay-to-win / incitation bots | Complexité |
|---|---|---|---|---|
| **C. Certificat** (recommandé v1) | atteste « Lithor n° 7/20, éclos le …, provenance … » ; image + identité figées | **la créature reste au compte qui l'a obtenue** ; le détenteur du jeton n'a qu'un affichage « certifié » (cadre, numéro) | **nul** : acheter le jeton n'achète rien en jeu | faible |
| S. Soulbound (ERC-5192) | idem C mais non transférable | sans objet | nul ; mais peu d'intérêt pour un joueur (on ne peut ni l'offrir ni le vendre) | faible |
| P. Propriété portable | **est** la créature : qui détient le jeton joue avec | le nouveau détenteur lie son wallet → la créature passe sur son compte ; **l'ancien perd l'accès** | **élevé** dès que les créatures ont un effet de jeu (combats, expéditions) ; incite au farming d'œufs par bots pour revente | élevée (§ 4.5) |
| P′. Portable neutralisé | comme P | utilisable, mais **exclue des classements, combats classés et récompenses** tant qu'elle n'est pas chez son propriétaire d'origine | modéré (collection seulement) | élevée |

Le ticket demande d'étudier « transfert externe et révocation accès ancien propriétaire » : c'est l'option P/P′,
décrite au § 4.5 pour être prête. Recommandation : **commencer par C** (le transfert du jeton ne touche pas le jeu),
et ne passer à P′ que si les créatures restent sans impact compétitif.

#### 4.4 Cycle de mint idempotent (commun à C, P, P′)

États de `nft_tokens.state` :

```
eligible ──(joueur : « Certifier »)──► reserved ──(bon EIP-712 signé, 24 h)──► voucher_issued
   ▲                                                                              │ tx envoyée par le wallet
   └──────────── expired (bon non utilisé, aucun évènement on-chain) ◄────────────┤
                                                                                  ▼
                                   pending (tx vue, non incluse) ──► included (N confirmations) ──► finalized
                                                                  └─► reorged (log removed) ──► pending/expired
```

- **Éligibilité** (serveur) : créature réelle (`scope='real'`, `synthetic=0`), propriétaire = demandeur, compte en
  règle (anti-bot #25/#91 sans suspension), wallet lié depuis ≥ 72 h (anti prise de contrôle), âge ≥ 18 déclaré,
  aucune ligne `nft_tokens` existante pour cette créature (sinon renvoyer la même — idempotent par `request_id`).
- **Bon EIP-712** : `{ to, tokenId, assetUuid(bytes16), editionId, metadataCID, deadline }`, domaine
  `{ name, version, chainId, verifyingContract }` → **pas de rejeu** sur un autre réseau, un autre contrat, une autre
  adresse (le bon est lié à `to`, donc inutile à un intercepteur) ; le contrat marque `tokenId` utilisé (le mint
  lui-même) et vérifie `deadline`.
- **Qui paie le gaz** : (a) le joueur (quelques centimes, mais il faut détenir de l'ETH/POL : frein majeur, et un
  achat de crypto par un joueur pour jouer est à éviter) ; (b) **Dig sponsorise** via un paymaster ERC-4337 ou un
  relayeur (≈ 0,01–0,05 € par mint sur L2 ; budget plafonné, ressource externe à autoriser). Recommandation :
  sponsorisé, plafonné, **uniquement après GO budget**.
- **Confirmation** : le serveur ne croit jamais le navigateur ; il lit les évènements `Transfer` du contrat
  (indexeur périodique + bouton « Actualiser »), avec **deux fournisseurs RPC** comparés. `included` après 12 blocs
  (Polygon : attendre le checkpoint), **`finalized`** sur le tag `finalized` du nœud. L'UI affiche « en cours de
  confirmation » jusqu'à `finalized`.
- **Réorganisation** : chaque évènement stocke `block_hash` ; à chaque passage l'indexeur revérifie les N derniers
  blocs ; un log `removed` ou un hash différent → retour à `pending`, jamais de suppression (journal en ajout seul).
- **Restauration de la base** (nouveau risque) : après un mint, la base n'est plus la seule vérité. Toute
  restauration (`scripts/restore-db.js`) devrait être suivie d'une **réconciliation depuis la chaîne** (rejouer les
  évènements du contrat depuis son bloc de déploiement) avant réouverture du module NFT. À ajouter à
  `docs/OPERATIONS.md` le jour du POC.

#### 4.5 Transfert externe, révocation, double usage (options P / P′)

- **Propriétaire effectif en jeu** = compte dont le wallet lié possède le jeton (`ownerOf` indexé). Transfert vers
  une adresse non liée → la créature passe en état « **hors du jeu** » (visible, non utilisable) pour l'ancien
  compte ; le nouveau détenteur lie son wallet → `creatures.owner_id` change (colonne déjà mutable), entrée
  `creature_ops` « transfert externe » ; `original_owner_id` reste (immuable).
- **Double usage impossible** : toute action de jeu sur une créature mintée vérifie `nft_tokens.chain_owner_user_id
  = owner_id` à `synced_at` récent ; une créature en `voucher_issued`/`pending` est **verrouillée** (pas d'échange
  interne #93, pas d'engagement en combat) jusqu'à `finalized` ou `expired`.
- **Échanges internes vs chaîne** : une créature mintée ne s'échange plus en interne (sinon deux registres de
  propriété). Retour au jeu possible par **« rapatriement »** : le détenteur brûle le jeton (`burn`), le serveur voit
  l'évènement et rattache la créature au compte lié ; le `token_id` ne sera jamais réémis.
- **Perte de wallet** : Dig ne peut ni ne doit récupérer un jeton (pas de fonction admin de transfert forcé dans le
  contrat : ce serait une porte dérobée). Option C : rien n'est perdu en jeu. Options P/P′ : la créature reste
  « hors du jeu » ; seule une décision du propriétaire, au cas par cas et avec preuve, pourrait la « réémettre » hors
  chaîne (le jeton perdu devient alors un simple souvenir) — **à éviter**, cela crée deux propriétaires.
- **Récupération du compte Dig** (#43/#125) : ne touche jamais le wallet ; après récupération ou changement de mot de
  passe, liaison de wallet **suspendue 72 h** et e-mail de notification (empêche un voleur de compte de lier son
  wallet et de minter à sa place).
- **Déliaison** : libre, sans perte de progression ; les jetons restent au wallet ; option C : aucune conséquence ;
  P/P′ : créatures mintées « hors du jeu » tant qu'aucun compte lié ne les détient.

#### 4.6 Métadonnées, images et persistance

- Métadonnées ERC-721 JSON **figées** : nom (« Lithor n° 7 / 20 »), image, attributs **immuables** seulement
  (espèce, édition, numéro, sexe, rareté, variante, stats de naissance, date d'éclosion). **Aucune donnée personnelle**
  (ni pseudo, ni identifiant de compte, ni UUID interne s'il est jugé identifiant : utiliser un hachage) — la chaîne
  est immuable, le RGPD (effacement) n'y peut rien.
- Stockage : **IPFS épinglé chez deux fournisseurs** (ex. Pinata + un second, ou nœud IPFS maison) et `tokenURI =
  ipfs://<CID>` ; alternative payée une fois : **Arweave** (permanence contractuelle, quelques centimes par Mo). Ne
  jamais pointer vers `dig.lodygames.com` (le jeton survit au site). Rappel : NFT.Storage « classique » a cessé
  d'accepter les envois en 2024 — un fournisseur gratuit peut disparaître.
- Données dynamiques (niveau, XP, surnom) : **hors chaîne**, affichées par Dig seulement.
- **Droits sur les images** : les visuels sont générés par IA (atelier #22/#135). Le droit d'auteur européen protège
  mal une image sans apport créatif humain ; les conditions du fournisseur d'IA attribuent la sortie à Dig mais ne
  garantissent pas l'absence de ressemblance avec une œuvre existante. Il faut une **licence écrite pour le
  détenteur** (usage personnel, non commercial, affichage ; Dig conserve les droits), une revue humaine anti-
  ressemblance et la validation visuelle du propriétaire (déjà exigée par #135).

#### 4.7 Contrat (pour le POC)

- `ERC721` + `EIP712` + `Ownable2Step` + `Pausable` d'**OpenZeppelin**, **non évolutif** (pas de proxy : l'émetteur ne
  peut pas changer les règles après coup), `maxSupply` immuable, `mintWithVoucher(voucher, sig)`, `burn` par le
  détenteur, `tokenURI` figé par `tokenId` (ou base CID figée), `setSigner` (rotation de la clé) et `pause`
  réservés à un **multisig** (Safe 2-sur-3) et non à une clé du serveur.
- **Clé de signature des bons** : hors du dossier applicatif, idéalement KMS/HSM (ressource cloud → autorisation
  AWS requise, interdite aujourd'hui) ; à défaut fichier dédié `root:dig 0600` hors dépôt, comme `/etc/dig/dig.env`.
  Fuite = bons frauduleux limités par `maxSupply`, par `to` et par le plafond de l'édition → pause + rotation.
- Sécurité : tests unitaires et fuzzing (Foundry), analyse statique (Slither), revue indépendante. Un contrat de
  ~150 lignes sur base OpenZeppelin : **audit léger** 3–8 k€, audit complet de cabinet 10–30 k€ (ordres de
  grandeur). Pas de réseau principal sans revue.

### 5. Menaces (modèle de menaces résumé)

| # | Menace | Effet | Mesure |
|---|---|---|---|
| T1 | Rejeu de la signature de liaison (SIWE) | lier le wallet d'un autre | nonce serveur à usage unique, 10 min, domaine + URI + chainId vérifiés |
| T2 | Rejeu / interception d'un bon de mint | mint pour un autre, double mint | bon lié à `to`, `chainId`, `verifyingContract`, `deadline` ; `tokenId` unique dans le contrat |
| T3 | Fuite de la clé de signature | mints frauduleux | KMS ou fichier protégé, plafonds, `pause` multisig, rotation `setSigner`, alerte sur mint inattendu (indexeur) |
| T4 | Double mint par course (deux onglets) | deux jetons pour une créature | `asset_uuid UNIQUE`, `request_id` idempotent, transaction SQLite, `tokenId` déterministe |
| T5 | Réorganisation de chaîne | état « minté » faux | `block_hash` stocké, finalité `finalized`, logs `removed` gérés |
| T6 | Restauration de la base après des mints | base et chaîne divergent | réconciliation depuis les évènements avant réouverture (§ 4.4) |
| T7 | Double usage après transfert externe | deux joueurs utilisent la même créature | option C (aucun usage transféré) ; P/P′ : verrou + vérif. `chain_owner_user_id` |
| T8 | Vol de compte Dig puis liaison d'un wallet pirate | vol de créature (P/P′) | 72 h de carence après liaison ou récupération, e-mail, re-saisie du mot de passe |
| T9 | Hameçonnage (faux site « mint Dig », faux contrat) | vol des actifs du joueur | adresse du contrat publiée sur le seul domaine officiel, message « Dig ne demande jamais ta phrase secrète », aucune approbation `setApprovalForAll` demandée |
| T10 | Farming d'œufs par bots pour revente (P) | triche, inflation, pression anti-bot | option C ; sinon anti-bot (#25/#91), drop au mérite manuel uniquement (déjà le cas #135), carence avant mint |
| T11 | Faux RPC / RPC en panne | état erroné ou bloqué | deux fournisseurs comparés ; panne = file d'attente, jamais de blocage du jeu |
| T12 | Métadonnées modifiées ou disparues | jeton « vide » | CID immuable, double épinglage ou Arweave |
| T13 | Abus d'administrateur | réémission, transfert forcé | contrat sans transfert forcé, multisig, `creature_audit`/`nft_ops` en ajout seul |
| T14 | Wallets « contrats » (Safe, smart wallets) | liaison impossible | vérification ERC-1271 / ERC-6492 |
| T15 | Mineur qui lie un wallet | conformité | déclaration 18 + avant liaison ; fonction masquée sinon (§ 6) |

### 6. Conformité Belgique / UE (synthèse non juridique — avis écrit requis avant réseau principal)

| Domaine | Point | Niveau pour l'option C gratuite | Ce qui le fait monter |
|---|---|---|---|
| **MiCA** (règl. UE 2023/1114) | les crypto-actifs **uniques et non fongibles** sont exclus ; une émission en grande série ou en copies interchangeables peut être requalifiée (considérant 11, lignes directrices ESMA) | faible (20 pièces uniques, numérotées, attributs propres, non vendues) | séries identiques (ERC-1155 N copies), vente, promesse de rendement |
| **Prestataire de services crypto** (MiCA, FSMA) | garde, échange, place de marché pour compte de tiers = activité agréée | faible (non-custodial, pas de marché propre) | wallet custodial, marché intégré, rachat des jetons |
| **Anti-blanchiment** (AMLR, règle de voyage) | vise les prestataires | faible | idem |
| **Jeux de hasard** (Commission des jeux de hasard, avis loot boxes 2018) | mise payante + hasard + gain ayant une valeur | faible si aucune mise payante | mint payant à contenu aléatoire, œufs achetables (VIP #130 !) puis revendables |
| **Consommateur** (dir. 2019/770 contenus numériques, pratiques déloyales 2005/29, CDE livre VI) | information, rétractation, pas de communication trompeuse (« investissement », « valeur ») | faible si gratuit et sans promesse | vente, publicité sur la revente |
| **Fiscalité** | TVA (OSS), revenus, DAC8 pour les prestataires | nul si gratuit | vente primaire, redevances |
| **RGPD** | une adresse liée à un compte est une donnée personnelle ; chaîne immuable | moyen | données personnelles dans les métadonnées ; conservation de l'adresse après déliaison |
| **Mineurs** | consentement numérique à 13 ans en Belgique (RGPD art. 8 + loi 30/07/2018) ; les wallets et la crypto sont, dans la pratique, réservés aux majeurs ; protection renforcée des mineurs (DSA art. 28) | à cadrer | toute incitation d'un mineur à détenir de la crypto ou des actifs échangeables |
| **Concours** (#27) | jeton attribué par classement = lot ; règlement | moyen pour le canal « classement » | valeur marchande affichée |
| **Stores d'applications** | Apple : un NFT ne peut pas débloquer de fonction ; Google : actifs tokenisés encadrés | nul (PWA web) | version store |

Mesures transverses : fonction **réservée aux 18 ans et plus** (case de déclaration + rappel), invisible sinon ;
**gratuite** ; **jamais de vente primaire ni de marché propre** ; aucune mention de valeur, de revente ou de
« drop NFT » dans le jeu, les actualités, les mails ou sur X ; page Confidentialité mise à jour ; règlement
spécifique si le canal « classement » donne droit à un certificat.

### 7. Parcours mobile portrait (390 × 844) — maquette textuelle

Point d'entrée unique, discret : **Profil → Compte → « Portefeuille (facultatif) »**, visible seulement si le
drapeau `nft` est ouvert et l'âge ≥ 18 déclaré. Aucune mention ailleurs (ni HUD, ni minage).

1. **Explication** (feuille plein écran) : « Facultatif. Ne change rien au jeu. Dig ne te demandera jamais ta phrase
   secrète. Frais réseau : offerts / X centimes. » → bouton « Lier un portefeuille » / « Plus tard ».
2. **Connexion** :
   - navigateur intégré d'un wallet (MetaMask mobile, Coinbase Wallet) : `window.ethereum` présent → connexion directe ;
   - navigateur ou PWA installée : fenêtre **WalletConnect / Reown AppKit** → liste des wallets → **deep link** vers
     l'application → retour. Difficulté connue : sur iOS, une PWA installée revient mal du deep link ; l'état est donc
     **côté serveur** (nonce) et l'écran reprend seul (« Signature reçue ? Vérifier »).
3. **Signature SIWE** (texte lisible : domaine, adresse, nonce, « aucune transaction, aucun frais ») → vérification
   serveur → « Lié : 0x12…ab ». Délier = un bouton.
4. **Certification d'une créature** : fiche créature → « Certifier (facultatif) » → récapitulatif (numéro, image,
   « irréversible », « aucun effet de jeu », frais) → transaction dans le wallet → retour → « Confirmation en cours »
   (barre, actualisation automatique) → « Certifiée ✔ » + lien vers l'explorateur.
5. **Erreurs** prévues : wallet absent, mauvais réseau (proposer le changement), signature refusée, nonce expiré,
   adresse liée à un autre compte, bon expiré (« Recommencer », même numéro), réseau saturé.

Contraintes : boutons ≥ 44 px, aucune fenêtre surgissante bloquée (ouverture sur geste), FR/EN/NL/ES, lisible
sans connaître la crypto, rien ne bloque la partie pendant l'attente.

### 8. Coûts estimatifs (ordres de grandeur, à revérifier au POC)

| Poste | Unique | Récurrent | Remarque |
|---|---|---|---|
| Développement POC testnet (contrat + liaison + mint + indexeur + UI) | 8–12 jours de session | — | réseau de test, aucun coût de gaz réel |
| Développement production (durcissement, réconciliation, admin, i18n, tests) | +8–10 jours | — | |
| Revue / audit du contrat | 3–8 k€ (léger) à 10–30 k€ (cabinet) | à chaque nouveau contrat | non négociable avant réseau principal |
| Avis juridique (MiCA, jeux de hasard, consommateur, RGPD) | 1,5–5 k€ | mise à jour annuelle | |
| Déploiement d'un contrat sur L2 | < 1–5 € | — | multisig Safe : quelques € de plus |
| Mint sponsorisé (L2) | — | 0,01–0,05 € / mint → 20 créatures fondatrices ≈ 1 € | négligeable à cette échelle |
| RPC (2 fournisseurs) | — | 0 € (offres gratuites) à ~50 €/mois | gratuit suffisant au début |
| IPFS épinglé ×2 / Arweave | — | 0–20 €/mois / quelques centimes une fois | |
| KMS (clé de signature) | — | ~1 €/mois + appels | **ressource AWS = autorisation spécifique** |
| WalletConnect / Reown | — | 0 € (palier gratuit) | identifiant de projet à créer (compte externe) |

Le coût dominant n'est ni le gaz ni l'hébergement : ce sont **l'audit, l'avis juridique et le temps de
développement**.

### 9. Quota fondateur et créatures déjà obtenues

- **Aucune promesse** : rien dans le jeu ne doit dire « NFT », « certifiable » ou « valeur » avant un GO de mise en
  service. L'édition fondatrice reste un objet de jeu.
- **Migration** : comme l'identité #135 est immuable et numérotée dès l'œuf, une créature obtenue aujourd'hui
  pourra être certifiée plus tard **sans aucune migration** (`token_id = serial`). Les œufs non éclos ne sont pas
  certifiables (le jeton représente la créature, ses attributs de naissance n'existent qu'après éclosion).
- **Quota fondateur** : plafond de l'édition (20) = `maxSupply` du contrat de l'édition ; certification ouverte aux
  20, à la demande, gratuitement, sans date limite (ou avec une fenêtre annoncée à l'avance).
- Canaux réservés (classement, VIP, événement) : la provenance est déjà conservée ; le canal **VIP** (#130) mérite
  une attention particulière : créature obtenue via un abonnement payant puis certifiée et revendable = proche
  d'une vente de crypto-actif → **exclure le canal VIP de la certification** tant que l'avis juridique ne l'a pas
  validé (question 4).

### 10. Plan de POC testnet à soumettre (rien de lancé)

Préalable : **GO distinct** du propriétaire (le déploiement d'un contrat, même sur réseau de test, est exclu du GO
actuel), décisions 1 à 3 ci-dessous.

| Phase | Contenu | Coût | Sortie attendue |
|---|---|---|---|
| P0 — local | contrat + tests Foundry (`anvil`, chaîne locale en mémoire, aucun réseau), bon EIP-712, `maxSupply`, burn, pause | 0 € | tests verts, rapport Slither |
| P1 — module serveur derrière drapeau `nft` OFF | tables § 4.2 (migration additive testée sur copie), SIWE, nonces, états, indexeur branché sur la chaîne locale, bac à sable #131 | 0 € | tests automatiques : rejeu, course, reorg simulé, restauration + réconciliation |
| P2 — réseau de test (Base Sepolia) | déploiement du contrat de test, wallets de test sans valeur, créatures **synthétiques** du bac à sable seulement, IPFS de test | 0 € (faucet) | mesure réelle : frais, latence, finalité, réorganisations |
| P3 — recette mobile | MetaMask mobile, Coinbase Wallet, Rainbow via WalletConnect, sur iOS Safari, iOS PWA, Android Chrome, Android PWA ; captures 390×844 | 0 € | grille de réussite par couple wallet/navigateur |
| P4 — bilan | rapport + décision go/no-go réseau principal (audit, avis juridique, budget, seuils d'audience #55) | — | — |

Critères d'arrêt : un parcours mobile principal non fiable (> 1 échec sur 5), une incohérence base/chaîne non
réparable automatiquement, ou un avis juridique défavorable.

### 11. Ce qui a été préparé pour #135 (et ce qui ne l'a pas été)

- **Rien à coder** : les champs et l'identité utiles existent déjà et sont testés (§ 2). Ajouter maintenant des
  tables NFT vides créerait une dépendance sans usage ; elles viendront au POC, **à côté** des tables #135.
- Invariants à **ne jamais casser** dans #135 (à rappeler aux prochaines sessions) : UUID, `serial`, `edition_id`,
  attributs de naissance et provenance immuables ; aucune suppression d'œuf/créature réels ; jamais de
  renumérotation ; sandbox/synthétique séparés du réel.
- Constat 1 (#135) : le **plafond d'une édition peut encore être augmenté** après émission (`saveEdition` ne
  refuse que la baisse sous `issued`). Pour une « édition limitée » crédible (et un futur `maxSupply`), proposer de
  le **figer** dès que l'édition passe `active` (question 6).
- Constat 2 (#135/#90) : la **suppression contrôlée d'un compte de test** (`server/playerAdmin.js`, liste des
  bloquants) ne mentionne pas `creature_eggs` / `creatures` : un compte de test supprimé laisserait un œuf réel
  orphelin (les triggers interdisent de le supprimer, `owner_id` pointerait vers un compte disparu). Aucun cas en
  production (0 œuf). Proposition : ajouter ces deux tables aux bloquants (question 7) — petit correctif hors
  périmètre de cette étude.

### 12. SHA, branche, vérification

- Branche : `docs/141-etude-nft-facultatifs` ; SHA sur `develop` : voir le commentaire du ticket et le rapport de nuit
  (fusion « Merge docs/141-etude-nft-facultatifs dans develop »).
- Rien à tester en jeu. Éléments cités vérifiables :
  `grep -n "trg_creatures_immutable\|idx_creature_eggs_serial\|mint_key" server/creatures.js`,
  `grep -n "below_issued" server/creatures.js` (seule la baisse du plafond est refusée),
  `grep -n "label:" server/playerAdmin.js` (bloquants de suppression).

### 13. Vérifications effectuées, limites, données des joueurs

- Lecture du ticket (aucun commentaire), de l'étude #55, du code et des tests #135 sur `origin/develop`.
- Agrégats en lecture seule de la base de production (comptes, œufs, créatures, éditions) ; aucune donnée
  personnelle consultée ni reproduite.
- `npm test` complet sur `develop` après fusion (documentation seule) — résultat dans le commentaire du ticket.
- **Non fait** (hors GO) : aucun contrat, aucun réseau (même de test), aucun appel RPC/IPFS/wallet, aucune mesure de
  frais réels, aucune consultation juridique. Les chiffres reflètent l'état connu à mi-2026.
- **Impact sur les données des joueurs : aucun.**

### 14. Déploiement, changelog, Bientôt

- **Non déployé, sans objet** : un rapport seul ne change pas le jeu. Production inchangée (`d6cb0ef`).
- Changelog joueur : **aucun** (étude, rien de visible). Onglet Bientôt : **aucune annonce** (NFT = exception de la
  politique bêta, rien n'est autorisé en développement ; annoncer « bientôt des NFT » serait une promesse interdite
  par le ticket).
- **Test fonctionnel à faire par le propriétaire : aucun en jeu** — lire § 1, 4.3, 9 et 10 et répondre aux
  décisions. Classement : **Après lancement**.

### 15. Choix faits seul

- Étude sans code : le GO exclut contrat, wallet et transaction ; le modèle #135 couvre déjà l'identité.
- Base recommandée devant Polygon PoS pour l'ergonomie mobile et la finalité, à confirmer par mesure au POC.
- Contrat non évolutif + multisig plutôt que proxy évolutif : le joueur garde la garantie que les règles du jeton ne
  changeront pas.
- Pas d'ERC-1155 en série pour les collections : risque MiCA « séries interchangeables ».
- Pas de redevances (ERC-2981) : ne pas tirer revenu d'un marché secondaire qu'on ne veut pas encourager.

### 16. Décisions demandées au propriétaire

1. **Ce que représente le jeton** : (a) **certificat de provenance cosmétique, la créature reste au compte en jeu**
   (recommandé) ; (b) soulbound non transférable ; (c) propriété portable neutralisée (exclue des classements et
   combats classés hors propriétaire d'origine) ; (d) propriété portable complète (déconseillé : pay-to-win).
2. **Réseau du POC** : (a) **Base Sepolia → Base** (recommandé) ; (b) Polygon Amoy → Polygon PoS ; (c) les deux au POC.
3. **Frais de mint** : (a) **sponsorisés par Dig, plafonnés** (recommandé, ≈ 1 € pour l'édition fondatrice) ;
   (b) payés par le joueur.
4. **Canaux certifiables** : (a) **minage, classement, événement ; pas VIP** tant que l'avis juridique ne l'a pas
   validé (recommandé) ; (b) tous.
5. **GO POC** : autoriser les phases P0–P1 (local, aucun réseau, aucune dépense), puis séparément P2–P3 (réseau de
   test, gratuit) — recommandé : P0–P1 seulement **après** la publication réelle de l'édition fondatrice #135.
6. **#135 — plafond figé** dès qu'une édition est `active` (recommandé : oui) ou modifiable vers le haut.
7. **#135/#90 — suppression d'un compte de test** : ajouter œufs et créatures réels aux bloquants (recommandé : oui).
8. **Âge** : fonction wallet réservée aux 18 ans et plus par déclaration (recommandé) ou contrôle plus fort.

### 17. Restant à réaliser

- Selon les décisions : ticket POC P0–P1 (après #135 publié), puis P2–P3 sous GO distinct ; avis juridique et
  revue du contrat avant tout réseau principal ; seuils d'audience #55.
- Petits correctifs #135 (questions 6 et 7), à traiter dans #135 si validés.
