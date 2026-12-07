# Ticket #123 — Étude économique : rentabilité de Dig, abonnement VIP, publicité facultative et équilibrage de la pioche

- Ticket : [#123 — [P1][Étude économique] Rentabilité Dig, abonnement VIP, publicité facultative et équilibrage pioche](https://github.com/ReC82/Dig/issues/123)
- Feu vert : « GO étude » du propriétaire, 07/12/2026 17:19 UTC ([commentaire](https://github.com/ReC82/Dig/issues/123#issuecomment-7490139620))
- Session : 07/12/2026 (DIGORCH), branche `docs/123-etude-rentabilite`
- Classement : **Après lancement**. L'étude ne bloque pas le MVP public. Rien n'est à activer avant d'avoir une audience.

## 1. État réel

**Étude livrée (rapport + simulateur), intégrée dans `develop`. Aucun déploiement nécessaire.**

Rien n'a changé dans le jeu : aucune activation commerciale, aucun réglage, aucun paiement, aucune régie, aucune dépense et aucune annonce. Le seul code ajouté est un outil d'étude, `tools/balance/vip-pickaxe-sim.js`. J'ai aussi ajouté une option facultative `adMult` au simulateur existant `tools/balance/economy-sim.js`. Ces fichiers ne sont pas servis aux joueurs.

Pas d'entrée de changelog joueur, car rien n'est visible en jeu (`Changelog-joueur: aucun (étude et outil de simulation)`).

## 2. Résumé pour décider (1 minute)

1. **Aujourd'hui, Dig ne peut pas être rentable, quel que soit le modèle.** La base compte 8 comptes, dont 1 de test ; 5 ont sauvegardé dans les dernières 24 h et 7 dans les 30 derniers jours. Avec les hypothèses médianes, la publicité rapporterait ≈ 2 €/mois et un VIP à 4,99 € moins de 1 €/mois. Les frais propres à Dig sont estimés à ≈ 35 €/mois.
2. **Seuil de rentabilité ≈ 180 à 200 joueurs actifs par mois (MAU)** avec les hypothèses médianes (VIP + publicité opt-in). La fourchette va de ≈ 30 MAU (hypothèses favorables) à ≈ 1 300–1 700 MAU (hypothèses défavorables). **La priorité économique est donc l'audience et la rétention**, pas le prix.
3. **Prix recommandé : 4,99 €/mois TTC.** C'est le meilleur revenu par joueur avec les hypothèses médianes, à peine devant 6,99 €. À 2,99 €, les frais fixes de paiement mangent ≈ 37 % du prix TTC.
4. **Un VIP « confort » ne fausse quasiment pas le classement manuel, à condition de ne pas toucher à la vitesse de recharge.**
   - Capacité +25 % : +0,5 à +1 % de blocs au clic.
   - Bonus de pièces ×2 sans publicité : 0 % pour celui qui regarde déjà la pub, +1,5 à +2,6 % pour celui qui ne la regarde pas.
   - Recharge 8 s : **+9 à +12 %**.
   - Capacité ×2 avec recharge 5 s : **+31 à +39 %**, à proscrire.
5. **La « pub » actuelle n'est pas une publicité.** C'est un compte à rebours simulé de 5 s qui donne **×2 pièces pendant 2 min, toutes les 5 min** (pas ×3). La récompense est décidée par le navigateur. La régie AdSense est **OFF**.
6. **Pioche : le vrai levier est l'arbre de vitesse, pas celui de capacité.** Les paliers observés (5 000 → 7 500 → 11 250) pèsent +2 à +4 % au classement. La vitesse au maximum (3 s) réduit la perte de la pioche de −59 % à −23 % pour l'assidu. Pour un arbre « moins généreux », c'est donc la vitesse qu'il faut freiner.

## 3. Données réelles (production, copie en lecture seule du 07/12, agrégats uniquement)

| Mesure | Valeur |
|---|---|
| Comptes | 8 (1 seul e-mail vérifié, 1 compte de test) ; créés : 1 en juin, 3 en novembre, 4 en décembre |
| Sauvegardes récentes | 5 en 24 h · 5 en 7 j · 7 en 30 j |
| Invités (sans compte) en base | 0 |
| Pioche (`pickaxe_charge_state`, 7 réserves) | réserve min 5 · moyenne ≈ 3 321 · max 7 500 ; 110 193 coups à pleine puissance |
| Recharges en pièces | **14 571 charges achetées pour 800 946 pièces** (≈ 55 pièces/charge, prix indexé sur la profondeur), par 2 joueurs |
| Arbres de pioche | 1 joueur au niveau 1 de capacité (7 500) et 1 joueur au niveau 1 de vitesse ; personne au-delà |
| Écarts anti-fraude de la pioche | 112 `fast_regen`, 3 `over_capacity` (observation seule) |
| Bouton bonus « pub » | utilisé au moins une fois par 6 comptes sur 8 |
| Régie publicitaire | `ad_settings.enabled = 0`, aucun fournisseur, promotion interne OFF |
| Paiements | `PAYMENTS_ENABLED = false` (#11), 0 commande de boutique livrée, registre de gemmes vide |
| Concours à lots réels | `contest_settings.enabled = 0` (carte cadeau configurée, jamais active) |
| Coûts IA tracés en base | ≈ 6,2 $ en novembre et ≈ 4,2 $ du 1er au 7 décembre (Atelier d'icônes) ; ≈ 0,2 $ de propositions de blocs |

**Limites de ces données.** L'échantillon est trop petit pour mesurer une conversion, une rétention ou un eCPM, et il est biaisé : ce sont des collègues invités. Les appels IA en texte (collections, badges, actualités) n'enregistrent pas leur coût, et la facture OpenAI réelle n'est pas lisible depuis la session. Les « pièces gagnées » des profils dominants (40 M) viennent du simulateur, pas des joueurs.

Le pic « ~11 000 » mentionné dans le ticket correspond au **niveau 2 de capacité (5 000 × 2,25 = 11 250)**. Aucun joueur ne l'a encore atteint.

## 4. Mécaniques réelles vérifiées dans le code

| Mécanique | Réalité |
|---|---|
| Bouton « Doubler vos récompenses » | `public/js/main.js` / `monetization.js` : modale simulée de 5 s, puis `setCoinBoost(2, 2 min)`, rechargement 5 min. Un boost en cours est **prolongé**, pas remplacé (#47). Plafond théorique : ×2 pendant 40 % du temps de jeu. La récompense est calculée côté navigateur : le serveur ne vérifie pas qu'une pub a été vue. |
| « ×3 pièces » | Seulement l'article `boost_x3_30m` (0,99 €) du catalogue en euros, **jamais achetable**. Aucun ×3 n'existe en jeu. |
| Pioche (#71) | Base 5 000 coups, +1 coup toutes les 10 s même hors ligne, seuil de reprise 10 %, coup émoussé = 1 dégât. Capacité ×1 / 1,5 / 2,25 / 3,25 / 4,75 / 7 / 10 / 15. Vitesse ×1 → ×0,3. Prix de chaque arbre : 5 à 300 💎 (605 💎 au total). Recharges +10/25/50 % à 3 pièces/charge × (1 + 5 %/m). Auto-Dig non concerné. |
| Boutique en euros (#11, #85) | Gemmes 5/20/60 à 0,99/2,99/7,99 €, skins retirés (#71), lot de 10 fragments en squelette désactivé. Aucun prestataire branché. |
| Publicité (#45) | Emplacements bannière AdSense pilotables, iframe sandbox, consentement v1, coupe-circuits `ADS_DISABLED` / `PROMO_DISABLED`. **Aucune pub récompensée réelle.** |

## 5. Simulations de la pioche et du VIP

Outil : `node tools/balance/vip-pickaxe-sim.js --runs 200`, environ 100 s. Il utilise le vrai code du jeu, le catalogue publié et un hasard à graine.

Lecture des tableaux :
- Chaque valeur est une médiane sur 200 saisons de 7 jours (nouveau joueur, pioche 5 000 / 10 s active).
- La mesure est le nombre de **blocs détruits au clic**, critère du classement (#73), comparé au même joueur gratuit.
- Le profil « régulier » de #49 regarde le bonus à chaque fois qu'il est disponible. C'est une hypothèse haute.

| Réglage (pour le payeur ou l'acheteur) | Débutant 20 min/j | Régulier 1 h/j **sans** pub | Régulier 1 h/j avec pub | Assidu 3 h/j | Bot nocturne |
|---|---|---|---|---|---|
| Gratuit actuel 5 000 / 10 s (référence) | 308 blocs | 672 | 682 | 803 | 1 195 |
| Arbre capacité niv. 1 (7 500) | 0 % | +1,9 % | +1,8 % | +1,6 % | +2,0 % |
| Arbre capacité niv. 2 (11 250) | 0 % | +4,5 % | +4,3 % | +3,7 % | +2,8 % |
| Arbre « moins généreux » niv. 2 (7 000) | 0 % | +1,6 % | +1,3 % | +0,9 % | +1,8 % |
| **VIP A : capacité +25 % (6 250)** | **0 %** | **+1,0 %** | **+0,7 %** | **+0,5 %** | +2,0 % |
| VIP B : capacité +50 %, recharge 8 s | 0 % | +11,9 % | +11,4 % | +8,9 % | +5,3 % |
| VIP C : capacité ×2, recharge 5 s | 0 % | +39,1 % | +38,3 % | +30,6 % | +13,7 % |
| **VIP bonus ×2 sans pub** (pioche gratuite) | **+2,6 %** | **+1,5 %** | **0 %** | **0 %** | — |
| VIP bonus ×3 sans pub | +4,9 % | +2,1 % | +0,6 % | +0,4 % | — |
| VIP B + bonus ×2 sans pub | +2,6 % | +13,1 % | +11,4 % | +8,9 % | — |

**Ce que montrent les chiffres**

- Le débutant ne vide jamais sa pioche (100 % de coups à pleine puissance). Ni la capacité ni la vitesse ne lui servent. Seul le bonus de pièces l'aide un peu, car il achète ses améliorations plus tôt.
- **La capacité pèse peu** : +50 % de capacité donne ≈ +2 %. **La vitesse de recharge pèse lourd** : passer de 10 s à 8 s donne ≈ +9 à +12 %. Un VIP qui accélère la recharge serait un vrai pay-to-win au classement manuel.
- **Le bonus ×2 « sans publicité »** donne au VIP exactement ce qu'un joueur gratuit obtient en regardant la pub. L'écart est nul pour qui regarde déjà, et de +1,5 à +2,6 % pour qui ne regarde pas. C'est acceptable si la même limite (×2, 2 min, toutes les 5 min) reste identique pour tous.
- **Le ×3 fait gagner beaucoup de pièces** (+23 % pour le régulier) **mais peu de classement** (+0,4 à +2 %), car les pièces achètent surtout Sac, Chance et Auto-Dig. Ce serait toutefois une inégalité visible et un avantage économique : non recommandé.
- Contre les bots, un VIP n'apporte rien d'utile. Un bot n'a d'ailleurs pas besoin de VIP, car les recharges en pièces lèvent déjà presque tout le frein (#71 : −70 % → −7 %).

**Progression moins généreuse sans pénaliser rétroactivement**

- La seule courbe qui compte au classement est la **vitesse** : de 10 s à 3 s au maximum, soit ×3,3 de recharge.
- Proposition à valider, non appliquée :
  - **plafonner l'arbre de vitesse vers 6–7 s** (×0,65 au maximum) pour les **nouveaux achats** ;
  - garder l'arbre de capacité tel quel : il sert le confort (moins de pannes) et pas le classement ;
  - **conserver à vie** les niveaux déjà achetés. Aujourd'hui, un seul joueur a un niveau de vitesse : il garde son 9 s.
- **Ne jamais vendre de gemmes contre des euros tant que les gemmes achètent la vitesse de la pioche.** Le catalogue en euros prévoit pourtant des gemmes à 0,99–7,99 €. Ce serait la voie pay-to-win la plus directe (≈ 605 💎 pour l'arbre complet, alors qu'un régulier gagne ≈ 25 💎 par saison).
- Rien ne rend le jeu gratuit pénible :
  - le débutant et le joueur occasionnel ne vident jamais la pioche ;
  - le régulier perd déjà −28 % avec 5 000 / 10 s (#71). Il ne faut **pas** durcir la base.

## 6. Modèle de coûts (hypothèses chiffrées, à corriger avec tes factures)

| Poste | Hypothèse | Nature |
|---|---|---|
| Serveur | Machine partagée de 2 vCPU, 3,8 Go de RAM et 96 Go de disque (77 % utilisés), qui héberge aussi d'autres projets. Part Dig estimée à 10–20 €/mois. | **Partagé**. Coût marginal par joueur ≈ 0 jusqu'à plusieurs centaines de joueurs simultanés (SQLite, un seul processus Node). |
| IA (images, textes) | Mesuré ≈ 6 $/mois tracé, réel estimé à 10–20 €/mois selon l'usage de l'Atelier | **Propre à Dig**, piloté par le plafond (#22, #110) |
| E-mails | SMTP one.com partagé (@lodywood.be) | Partagé, marginal ≈ 0 |
| Domaines | lodygames.com / lodylands.com, ≈ 1–3 €/mois | Partagé |
| Sauvegardes hors machine (#36) | Pas encore actives (S3 reporté) ; ≈ 0,1–1 €/mois si activées | Propre à Dig |
| Outils de développement (abonnement Claude, temps du propriétaire) | Non chiffré : à toi de décider s'il entre dans le seuil | Partagé |
| **Total retenu** | **défavorable 60 € · médian 35 € · favorable 20 € par mois** | |

### Revenu net d'un abonnement (par mois)

Hypothèses : TVA belge 21 % (OSS : 17–27 % selon le pays du joueur) ; 1 $ ≈ 0,86 €.

| Prix TTC | Hors TVA | Net via Paddle (MoR, 5 % + 0,50 $) | Net via Stripe (1,5 % + 0,25 € + Billing 0,7 % + Tax 0,5 %) |
|---|---|---|---|
| 2,99 € | 2,47 € | **1,89 €** (63 % du prix) | 2,14 € |
| 4,99 € | 4,12 € | **3,44 €** (69 %) | 3,74 € |
| 6,99 € | 5,78 € | **5,00 €** (72 %) | 5,34 € |

- Paddle (ou Lemon Squeezy) est un **Merchant of Record** : il est le vendeur légal, collecte et reverse la TVA de chaque pays, gère les factures et les litiges. Il coûte ≈ 0,30 € de plus par mois que Stripe, mais t'évite l'inscription OSS et les déclarations trimestrielles. Recommandé pour un projet de cette taille.
- Paddle annonce parfois 10 % pour les transactions de moins de 10 $ : à confirmer avec eux.
- Non modélisé : ton impôt et tes cotisations (statut d'indépendant complémentaire ou non), à voir avec un comptable.

### Publicité récompensée opt-in (hypothèses, rien n'est mesuré)

| | Défavorable | Médian | Favorable |
|---|---|---|---|
| Pubs vues / joueur actif / jour (rechargement 5 min) | 1,5 | 3 | 5 |
| Taux de remplissage | 50 % | 70 % | 90 % |
| eCPM net éditeur (web, BE/FR/NL) | 2 € | 6 € | 12 € |
| Revenu par joueur actif quotidien et par mois | 0,05 € | 0,38 € | 1,62 € |
| Ratio DAU/MAU | 0,25 | 0,30 | 0,35 |

### Seuil de rentabilité (MAU nécessaires pour couvrir les coûts propres à Dig)

Hypothèses de conversion au VIP parmi les MAU :
- **défavorable 1 % · médian 2,5 % · favorable 5 %** ;
- élasticité au prix : ×1,3 à 2,99 €, ×1 à 4,99 €, ×0,65 à 6,99 € ;
- un VIP ne voit plus de pub : son revenu publicitaire est retiré du calcul.

| Prix | Défavorable (60 €) | **Médian (35 €)** | Favorable (20 €) | Revenu médian à 100 MAU · 1 000 MAU |
|---|---|---|---|---|
| Publicité seule | 5 334 MAU | 309 MAU | 36 MAU | 11 € · 113 € |
| VIP 2,99 € + pub | 1 681 | 205 | 31 | 17 € · 171 € |
| **VIP 4,99 € + pub** | **1 317** | **178** | **29** | **20 € · 197 €** |
| VIP 6,99 € + pub | 1 375 | 182 | 29 | 19 € · 193 € |
| VIP 4,99 € seul (sans pub) | 1 742 | 407 | 117 | 9 € · 86 € |

- **Aujourd'hui** (8 comptes, 5 actifs) : pub médiane ≈ 1,9 €/mois et VIP ≈ 0,7 €/mois. Brancher un paiement ou une régie coûterait plus de travail que cela ne rapporterait.
- Le résultat dépend surtout du **nombre de joueurs actifs**. Entre 4,99 € et 6,99 €, l'écart est faible ; 2,99 € rapporte le moins par joueur.
- Rétention : avec un taux de résiliation mensuel de 10–20 %, un abonné reste en moyenne 5 à 10 mois. Un VIP de 4,99 € vaut donc ≈ 17–34 € net sur sa durée de vie.

## 7. Publicité : régie, consentement, mineurs

- **Régie compatible avec la pub récompensée sur le web** :
  - **Google AdSense « H5 Games Ads » (Ad Placement API)** : sur candidature, accès non garanti, programme encore présenté comme bêta fermée. Les formats « interstitiel » et « récompensé » ne sont accordés qu'aux comptes acceptés.
  - Règles : la pub récompensée doit être **demandée par le joueur à chaque fois** ; la récompense doit s'utiliser dans le jeu ; aucune formulation du type « aide-nous ».
  - Les bannières AdSense classiques déjà préparées (#45) **ne font pas** de pub récompensée.
  - Alternatives à étudier au moment voulu : régies spécialisées dans les jeux HTML5, ou portails de jeux, qui imposent l'hébergement chez eux.
- **Consentement (UE)** :
  - Google exige une **CMP certifiée IAB TCF v2.2** pour diffuser dans l'EEE.
  - La bannière de consentement maison (v1) ne suffira pas pour des annonces personnalisées.
  - Sans consentement, il faut des annonces non personnalisées, avec un eCPM nettement plus bas (déjà inclus dans le scénario défavorable).
- **Mineurs** :
  - Dig n'a **aucune vérification d'âge**.
  - Consentement numérique en Belgique : 13 ans.
  - Il faut au minimum : traitement « moins de l'âge du consentement » (TFUA, annonces non personnalisées) pour les comptes déclarés mineurs ou par défaut, catégories sensibles bloquées, aucune incitation directe des enfants à acheter (directive sur les pratiques commerciales déloyales, annexe I point 28).
- **Mécanique proposée, identique pour tous** : garder le ×2 pendant 2 min toutes les 5 min, avec le bouton ouvert par le joueur et jamais de pub automatique.
  - La récompense reste modeste, donc la fraude reste peu rentable.
  - Sans vérification côté serveur (non fournie par l'API web), un joueur peut s'accorder le bonus sans voir la pub. C'est déjà le cas aujourd'hui et cela coûte peu.

## 8. VIP facultatif : contenu recommandé, conformité de l'abonnement

**Contenu recommandé (« VIP Confort »)** :
1. **Pas de publicité** (bannières + promotion) et **bonus ×2 de 2 min sans visionnage**, avec exactement les mêmes limites (rechargement 5 min, ×2, pas de cumul supplémentaire).
2. **Capacité de pioche +25 %**, calculée sur la base, **sans changer la vitesse de recharge**.
3. Confort sans effet sur le classement : badge et cadre « Soutien », couleur de pseudo distincte de celle des pionniers (#119), historique et statistiques détaillées, sons ou thèmes.

**À exclure** : vitesse de recharge, ×3, gemmes, fragments, coffres ou tout objet aléatoire payant (loot boxes interdites en Belgique), points de saison, cumul avec les lots réels.

**Classement** : avec le contenu recommandé, l'avantage mesuré est de ≈ +0,5 à +2,6 %, soit l'écart déjà possible en regardant la pub. Si un concours à **lots réels** est un jour activé (#27/#33/#34, aujourd'hui OFF), il faudra soit exclure les avantages VIP du classement à lots, soit obtenir une validation juridique.

**Abonnement : obligations UE/BE à vérifier par un juriste avant tout lancement** (ceci n'est pas un avis juridique) :
- prix TTC clair avant l'achat ;
- conditions générales de vente et identité du vendeur ;
- droit de rétractation de 14 jours, perdu seulement avec consentement exprès et e-mail de confirmation ;
- **résiliation aussi simple que la souscription** (bouton dans Profil), sans piège ;
- rappel avant renouvellement si l'offre est annuelle ;
- fonction de rétractation en ligne (directive (UE) 2023/2673, applicable depuis le 19/06/2026) ;
- remboursement parental pour les mineurs ;
- à la résiliation, perte des avantages **sans rien retirer de ce qui a été gagné en jouant**. Une capacité au-dessus du maximum se gère comme le « surplus » de #71 : conservé jusqu'à consommation, sans recharge.

Prérequis technique avant tout VIP :
- registre serveur des droits VIP (comme le registre de gemmes) ;
- webhooks signés et idempotents du prestataire ;
- application côté serveur de la capacité (`observeSave` de la pioche, déjà en place) ;
- e-mail de confirmation (#43).

## 9. Recommandations chiffrées (ordre conseillé)

1. **Maintenant : rien activer.** L'effort doit aller à l'audience et à la rétention : bêta, parrainage (#99), installation sur l'écran d'accueil (#96), Discord (#104). Le revenu possible avant ≈ 150–200 MAU est inférieur à 20 €/mois.
2. **Dès ≈ 100 MAU** : demander l'accès à H5 Games Ads (gratuit, délai d'acceptation), installer une CMP certifiée et remplacer la modale simulée par la vraie pub récompensée, avec la même récompense ×2 / 2 min / 5 min.
3. **Dès ≈ 150–200 MAU** : VIP Confort à **4,99 €/mois** via un Merchant of Record (Paddle ou Lemon Squeezy), avec résiliation en un clic et validation juridique préalable. Option annuelle à 39,99 € (≈ 33 % de réduction), utile pour la rétention.
4. **Pioche** : ne pas toucher à la base (5 000 / 10 s). Plafonner l'arbre de vitesse des **nouveaux** achats autour de 6–7 s. Ne pas vendre de gemmes en euros. Limiter les recharges en pièces (3 par jour, question 1 de #71) avant toute monétisation, car c'est la faille anti-bot.
5. **Télémétrie à ajouter avant de décider, sans données personnelles** : nombre de joueurs actifs par jour et par mois (agrégé), rétention J1/J7/J30, nombre de bonus « pub » cliqués par jour et nombre de pannes de pioche par joueur actif. Aujourd'hui, ces chiffres ne sont pas mesurables proprement : `adLastWatched` ne garde que la dernière date.

## 10. Risques

- **Hypothèses non mesurées** (conversion, eCPM, rétention) : le seuil peut varier d'un facteur 40 entre le cas favorable et le cas défavorable.
- **Pay-to-win** : tout VIP qui touche la vitesse de recharge, la vente de gemmes ou un ×3 crée un écart de 9 à 39 % au classement manuel.
- **Juridique** : loot boxes (BE), lots réels avec avantage payant, mineurs, consentement, résiliation.
- **Dépendance à la régie** : l'accès à la pub récompensée web n'est pas garanti.
- **Coûts IA** : ils sont aujourd'hui le premier coût variable propre à Dig. Garder les plafonds.
- **Image** : une pub intrusive ou une pression à l'achat dans un jeu joué par des collègues et des enfants ferait plus de tort que les quelques euros rapportés.

## 11. Fichiers, SHA, procédure de test

- `tools/balance/vip-pickaxe-sim.js` (nouveau) : simulation VIP / arbres de pioche, médianes, écart au classement.
- `tools/balance/economy-sim.js` : option de profil facultative `adMult`. La valeur par défaut est inchangée (×2), et les résultats existants sont identiques.
- Ce rapport.
- Reproduire : `node tools/balance/vip-pickaxe-sim.js --runs 200`, environ 100 s, base temporaire dans `/tmp`, jamais la production.
- Données réelles : lues sur une copie `.backup` de la base de production, puis copie supprimée ; seuls des agrégats sont publiés.
- SHA sur `develop` : voir la section « Intégration » ci-dessous.

## 12. Vérifications, limites, impact sur les joueurs

- Aucune donnée joueur lue au-delà d'agrégats. Rien n'a été écrit en production.
- `npm test` complet sur la branche (voir l'intégration).
- Non vérifiés : facture réelle de l'hébergement et d'OpenAI, éligibilité actuelle à H5 Games Ads, conditions exactes de Paddle sous 10 $. Les sources publiques consultées le 07/12 sont listées ci-dessous.

## 13. Déploiement

**Non déployé, et inutile** : ni code de jeu, ni réglage, ni contenu joueur. La production reste au SHA en service.

**Test fonctionnel à faire par le propriétaire** : aucun test en jeu. Il suffit de lire ce rapport et de répondre aux décisions ci-dessous.

## 14. Choix techniques faits seul

- J'ai réutilisé le simulateur de #49/#71, sans en créer un nouveau. L'option `adMult` y est rétrocompatible.
- Le bot est exclu des scénarios d'abonnement.
- Le prestataire de paiement est modélisé comme Merchant of Record par défaut : c'est le plus simple pour la TVA OSS d'un indépendant.

## 15. Décisions demandées au propriétaire (aucune n'est urgente)

1. **Contenu du VIP** : (a) VIP Confort recommandé (sans pub, ×2 sans visionnage avec les mêmes limites, capacité +25 %, cosmétiques), (b) sans aucun effet sur la pioche, (c) autre. **Recommandation : (a)**.
2. **Prix indicatif** : 2,99 / **4,99** / 6,99 € par mois. **Recommandation : 4,99 €**, plus une option annuelle à 39,99 €.
3. **Seuil de lancement** : n'ouvrir la pub récompensée qu'à ≈ 100 MAU et le VIP qu'à ≈ 150–200 MAU ? **Recommandation : oui.**
4. **Arbre de vitesse de la pioche** : plafonner les **nouveaux** achats vers 6–7 s, en gardant à vie les niveaux acquis ? **Recommandation : oui**, ticket séparé le jour venu.
5. **Gemmes en euros** : les retirer définitivement du catalogue tant qu'elles achètent la vitesse de la pioche ? **Recommandation : oui.**
6. **Télémétrie agrégée** (actifs, rétention, clics bonus, pannes) : ouvrir un ticket ? **Recommandation : oui, priorité P2.**

## 16. Reste à réaliser

Rien dans ce ticket d'étude. Les suites éventuelles (télémétrie, arbre de vitesse, CMP, régie, VIP) feront chacune l'objet d'un ticket séparé, sur décision du propriétaire.

### Sources publiques consultées (07/12/2026)

- [Google — Ad Placement API (H5 Games Ads)](https://developers.google.com/ad-placement/apis) · [Inscription bêta](https://developers.google.com/ad-placement/docs/beta) · [Règles des annonces récompensées](https://support.google.com/publisherpolicies/answer/11975916) · [AdSense H5 games ads](https://adsense.google.com/start/h5-games-ads/)
- [Paddle — tarifs](https://paddle.com/pricing) · [Paddle vs Stripe](https://www.paddle.com/stripe-vs-paddle)
- [Stripe — tarifs EEE (mise à jour 2023)](https://support.stripe.com/questions/pricing-updates-for-businesses-based-in-the-european-economic-area-(eea)) · [Stripe — tarifs](https://stripe.com/en-DE/pricing)
- Conformité : reprise de l'analyse de `2026-11-06_ticket-85-lot-fragments-euros.md` § 7.

## Intégration (07/12/2026)

- Branche `docs/123-etude-rentabilite` (`0e59b6a`), **SHA sur `develop` : `54bc047`** (fusion `--no-ff` ; `develop` n'avait pas bougé depuis la base `aad4b9d`, l'arbre fusionné est celui testé).
- Tests locaux : `npm test` complet **1 421 / 1 421** sur la branche ; `node scripts/check-player-changelog.js` : 38 entrées valides ; simulation `--runs 200` exécutée (≈ 98 s).
- GitHub Actions : voir le commentaire du ticket (`node scripts/ci-status.js 54bc047`).
- Production : inchangée (`1c2ac39`), aucun déploiement nécessaire (aucun fichier servi aux joueurs).
